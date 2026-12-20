import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ClipboardList,
  Compass,
  LayoutDashboard,
  MapPin,
  Menu,
  PackageCheck,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Truck,
  X,
} from 'lucide-react';
import { API_BASE_URL, DEMO_ROLES, ROLE_LABELS, ROLE_SUBTITLES, apiCall, type Item, type Role } from '../api';
import { BrandLogo } from './BrandLogo';
import { AnimatedCounter } from './AnimatedCounter';
import { WinterGarment } from './WinterGarment';
import { WinterGarmentArt } from './WinterGarmentArt';

interface WorkspaceProps {
  role: Role;
  demoMode: boolean;
  onRoleChange: (role: Role, nextTab?: string) => void;
  initialTab?: string;
  onSignOut: () => void;
  onBackToLanding: () => void;
}

const TAB_ICONS: Record<string, typeof LayoutDashboard> = {
  Overview: LayoutDashboard,
  'Collection Centre': PackageCheck,
  Requests: ClipboardList,
  Tasks: Truck,
  Deliveries: Compass,
  Activity: Activity,
};

function defaultTabForRole(role: Role) {
  if (role === 'coordinator') return 'Overview';
  if (role === 'collection-centre') return 'Collection Centre';
  if (role.startsWith('shelter')) return 'Requests';
  return 'Tasks';
}

export function Workspace({ role, demoMode, onRoleChange, initialTab, onSignOut, onBackToLanding }: WorkspaceProps) {
  const prefersReduced = useReducedMotion();
  const [tab, setTab] = useState(initialTab || defaultTabForRole(role));
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [inventory, setInventory] = useState<Item[]>([]);
  const [requests, setRequests] = useState<Item[]>([]);
  const [tasks, setTasks] = useState<Item[]>([]);
  const [deliveries, setDeliveries] = useState<Item[]>([]);
  const [events, setEvents] = useState<Item[]>([]);
  const [dashboard, setDashboard] = useState<Item | null>(null);
  const [ledger, setLedger] = useState<Item | null>(null);
  const [redirectTargets, setRedirectTargets] = useState<Record<string, string>>({});

  const [loading, setLoading] = useState(false);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [itemType, setItemType] = useState('BLANKET');
  const [quantity, setQuantity] = useState(20);
  const [point, setPoint] = useState('CP-001');
  const [priority, setPriority] = useState('NORMAL');
  const [notes, setNotes] = useState('');
  const [verificationQuantities, setVerificationQuantities] = useState<Record<string, number>>({});
  const [verificationConditions, setVerificationConditions] = useState<Record<string, 'GOOD' | 'FAIR'>>({});
  const [match, setMatch] = useState<Item | null>(null);

  const coordinator = role === 'coordinator';
  const collectionCentre = role === 'collection-centre';
  const shelter = role.startsWith('shelter');
  const volunteer = role.startsWith('volunteer');

  const tabs = collectionCentre
    ? ['Collection Centre']
    : coordinator
      ? ['Overview', 'Collection Centre', 'Requests', 'Tasks', 'Activity']
      : shelter
        ? ['Requests', 'Deliveries']
        : ['Tasks'];

  useEffect(() => {
    if (initialTab && tabs.includes(initialTab)) {
      setTab(initialTab);
    } else if (!tabs.includes(tab)) {
      setTab(defaultTabForRole(role));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role, initialTab]);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [r, t, dv] = await Promise.all([
        coordinator || shelter ? apiCall('/requests', role) : Promise.resolve({ items: [] }),
        coordinator || volunteer ? apiCall('/tasks', role) : Promise.resolve({ items: [] }),
        coordinator || shelter || volunteer ? apiCall('/deliveries', role) : Promise.resolve({ items: [] }),
      ]);
      setRequests(r.items || []);
      setTasks(t.items || []);
      setDeliveries(dv.items || []);
      if (coordinator) {
        const [i, d, e, l] = await Promise.all([
          apiCall('/inventory', role),
          apiCall('/dashboard', role),
          apiCall('/events', role),
          apiCall('/ledger/verify', role),
        ]);
        setInventory(i.items || []);
        setDashboard(d);
        setEvents(e.items || []);
        setLedger(l);
      } else if (collectionCentre) {
        const [i] = await Promise.all([
          apiCall('/inventory', role),
        ]);
        setInventory(i.items || []);
        setDashboard(null);
        setEvents([]);
        setLedger(null);
      } else {
        setInventory([]);
        setDashboard(null);
        setEvents([]);
        setLedger(null);
      }
      setHasLoadedOnce(true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [role, coordinator, collectionCentre, shelter, volunteer]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    const timer = setInterval(() => void refresh(), 10000);
    return () => clearInterval(timer);
  }, [refresh]);

  async function act(path: string, method = 'POST', body?: Item) {
    setError('');
    setNotice('');
    try {
      const result = await apiCall(path, role, method, body);
      setNotice('Saved successfully');
      await refresh();
      return result;
    } catch (e) {
      setError((e as Error).message);
      return null;
    }
  }

  const handleRoleSelect = (next: Role) => {
    setMatch(null);
    setNotice('');
    setError('');
    setTab(defaultTabForRole(next));
    onRoleChange(next, defaultTabForRole(next));
  };

  // Real derived metrics from live API responses only (no hardcoded stats)
  const totalVerifiedDonations = inventory.filter((x) => x.status === 'VERIFIED').length;
  const completedDeliveries = deliveries.filter((d) => d.status === 'ACCEPTED').length;
  const pendingAllocations = requests.reduce(
    (sum, r) => sum + (r.progress?.allocations?.filter((a: Item) => a.status === 'RESERVED').length || 0),
    0
  );
  const flaggedRequests = requests.filter(
    (r) =>
      r.progress?.surplus > 0 ||
      r.progress?.reserved > Math.max(0, r.quantity - (r.progress?.accepted || 0) - (r.progress?.inTransit || 0))
  );
  const compatibleRedirectRequests = (delivery: Item) => {
    const sourceRequest = requests.find((request) => request.requestId === delivery.requestId);
    if (!sourceRequest) return [];
    return requests.filter(
      (request) =>
        request.status === 'ACTIVE' &&
        request.shelterId !== delivery.destinationShelterId &&
        request.itemType === sourceRequest.itemType &&
        Number(request.quantity) -
          Number(request.progress?.accepted || 0) -
          Number(request.progress?.inTransit || 0) >=
          Number(delivery.quantity)
    );
  };

  const pageSubtitle = coordinator
    ? tab === 'Collection Centre'
      ? 'Register incoming donations, verify physical quantities, and monitor live verified stock lots.'
      : 'Coordinate verified stock, shelter demand, allocations, and ledger integrity.'
    : collectionCentre
      ? 'Register donations, verify physical quantities, and inspect this collection centre’s stock.'
    : shelter
      ? 'Publish versioned winter relief requests and confirm incoming deliveries.'
      : 'Claim available pickup tasks and update delivery milestones from the field.';

  return (
    <div className="workspace-shell">
      <div
        className={`sidebar-overlay ${mobileMenuOpen ? 'open' : ''}`}
        onClick={() => setMobileMenuOpen(false)}
        aria-hidden="true"
      />

      <aside className={`workspace-sidebar ${mobileMenuOpen ? 'open' : ''}`} aria-label="Workspace navigation">
        <div className="sidebar-brand-row">
          <BrandLogo onClick={onBackToLanding} />
          <button
            type="button"
            className="mobile-close-btn"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation menu"
          >
            <X size={18} />
          </button>
        </div>

        <button type="button" className="back-landing-btn" onClick={onBackToLanding}>
          <ArrowLeft size={14} /> Back to landing
        </button>

        <p className="sidebar-section-label">{demoMode ? 'DEMO WORKSPACE' : 'NETWORK WORKSPACE'}</p>
        <nav className="sidebar-nav">
          {tabs.map((x) => {
            const Icon = TAB_ICONS[x] || LayoutDashboard;
            const isSelected = tab === x;
            return (
              <button
                key={x}
                type="button"
                className={`sidebar-nav-btn ${isSelected ? 'active' : ''}`}
                onClick={() => {
                  setTab(x);
                  setMobileMenuOpen(false);
                }}
              >
                <Icon size={17} />
                <span>{x}</span>
                {isSelected && <motion.span layoutId="active-nav-pill" className="active-nav-glow" />}
              </button>
            );
          })}
        </nav>

        <div className="sidebar-footer-card">
          <div className="sidebar-role-chip">
            <span className="role-avatar">{ROLE_LABELS[role].slice(0, 2).toUpperCase()}</span>
            <div>
              <b>{ROLE_LABELS[role]}</b>
              <small>{ROLE_SUBTITLES[role]}</small>
            </div>
          </div>
          <p className="sidebar-disclaimer">
            {demoMode ? 'Synthetic demo data · No live relief operations' : 'Access is limited to your assigned role'}
          </p>
        </div>
      </aside>

      <main className="workspace-main">
        <header className="workspace-topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="mobile-menu-btn"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
            >
              <Menu size={20} />
            </button>
            <div className="topbar-breadcrumb">
              <strong>{tab}</strong>
              <span className="crumb-sep">/</span>
              <span className="crumb-role">{ROLE_LABELS[role]}</span>
            </div>
          </div>

          <div className="topbar-actions">
            <button
              type="button"
              className="btn-glass btn-sm"
              onClick={() => void refresh()}
              disabled={loading}
            >
              <RefreshCw size={14} className={loading ? 'spin' : ''} />
              <span>{loading ? 'Refreshing…' : 'Refresh'}</span>
            </button>

            {demoMode ? (
              <label className="role-select-wrap">
                <span className="sr-only">Demo identity</span>
                <select
                  aria-label="Demo identity"
                  value={role}
                  onChange={(e) => handleRoleSelect(e.target.value as Role)}
                  className="winter-select"
                >
                  {DEMO_ROLES.map((key) => (
                    <option key={key} value={key}>{ROLE_LABELS[key]} demo</option>
                  ))}
                </select>
              </label>
            ) : (
              <button type="button" className="btn-glass btn-sm" onClick={onSignOut}>Sign out</button>
            )}
          </div>
        </header>

        <div className="workspace-content">
          <div className="workspace-hero-header">
            <div>
              <span className="eyebrow">
                <Sparkles size={12} /> GET WARMTH WHERE IT'S NEEDED
              </span>
              <h1>{tab}</h1>
              <p>{pageSubtitle}</p>
            </div>
            <div className="header-garment-accent" aria-hidden="true">
              <WinterGarment
                kind={
                  tab === 'Collection Centre'
                    ? 'jacket'
                    : volunteer
                      ? 'gloves'
                      : shelter
                        ? 'blanket'
                        : 'sweater'
                }
                size="sm"
                floatDelay={0.2}
                lazy={true}
              />
            </div>
          </div>

          {!API_BASE_URL && (
            <div className="winter-alert error" role="alert">
              <AlertTriangle size={16} />
              <span>Backend URL is missing. Set <code>VITE_API_BASE_URL</code> in <code>frontend/.env.local</code>.</span>
            </div>
          )}
          <AnimatePresence>
            {error && (
              <motion.div
                key="error"
                className="winter-alert error"
                role="alert"
                initial={prefersReduced ? false : { opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
              >
                <ShieldAlert size={16} />
                <span>{error}</span>
                <button type="button" className="alert-dismiss" onClick={() => setError('')} aria-label="Dismiss error">
                  <X size={14} />
                </button>
              </motion.div>
            )}
            {notice && (
              <motion.div
                key="notice"
                className="winter-alert success"
                role="status"
                initial={prefersReduced ? false : { opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
              >
                <CheckCircle2 size={16} />
                <span>{notice}</span>
                <button type="button" className="alert-dismiss" onClick={() => setNotice('')} aria-label="Dismiss notice">
                  <X size={14} />
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          <AnimatePresence mode="wait">
            <motion.div
              key={`${role}-${tab}`}
              initial={prefersReduced ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReduced ? undefined : { opacity: 0, y: -8 }}
              transition={{ duration: 0.28, ease: 'easeOut' }}
              className="tab-panel"
            >
              {/* COORDINATOR OVERVIEW */}
              {coordinator && tab === 'Overview' && (
                <>
                  {!hasLoadedOnce && loading ? (
                    <div className="metric-grid">
                      {[1, 2, 3, 4].map((n) => (
                        <div key={n} className="glass-card metric-card skeleton-card" />
                      ))}
                    </div>
                  ) : (
                    <>
                      <div className="metric-grid">
                        <MetricCard
                          title="Available blankets"
                          value={dashboard?.inventory?.blankets}
                          accent="cyan"
                          hint="Verified & unreserved"
                          garment="blanket"
                        />
                        <MetricCard
                          title="Available jackets"
                          value={dashboard?.inventory?.jackets}
                          accent="lavender"
                          hint="Verified & unreserved"
                          garment="jacket"
                        />
                        <MetricCard
                          title="Active requests"
                          value={dashboard?.activeRequests}
                          accent="amber"
                          hint="Open shelter demand"
                        />
                        <MetricCard
                          title="In transit"
                          value={dashboard?.inTransitDeliveries}
                          accent="ice"
                          hint="Moving to shelters"
                        />
                      </div>

                      <div className="metric-grid secondary-stats">
                        <div className="glass-card stat-mini">
                          <span>Verified lots</span>
                          <strong><AnimatedCounter value={totalVerifiedDonations} /></strong>
                        </div>
                        <div className="glass-card stat-mini">
                          <span>Reserved units</span>
                          <strong><AnimatedCounter value={dashboard?.inventory?.reserved} /></strong>
                        </div>
                        <div className="glass-card stat-mini">
                          <span>Pending allocations</span>
                          <strong><AnimatedCounter value={pendingAllocations} /></strong>
                        </div>
                        <div className="glass-card stat-mini">
                          <span>Completed deliveries</span>
                          <strong><AnimatedCounter value={completedDeliveries} /></strong>
                        </div>
                      </div>
                    </>
                  )}

                  <div className="overview-split">
                    <section className="glass-card panel-card">
                      <div className="panel-head">
                        <div>
                          <h2>Action required</h2>
                          <p>Requests with surplus or excess reserved inventory</p>
                        </div>
                        <span className="count-pill">{flaggedRequests.length}</span>
                      </div>

                      {flaggedRequests.length > 0 ? (
                        <div className="list-stack">
                          {flaggedRequests.map((r) => (
                            <div key={r.requestId} className="list-row">
                              <div>
                                <b>{r.requestId}</b>
                                <small>Review changed need and release eligible reservations.</small>
                              </div>
                              <button type="button" className="btn-glass btn-sm" onClick={() => setTab('Requests')}>
                                Review
                              </button>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="empty-state-inline">
                          <CheckCircle2 size={18} className="text-cyan" />
                          <span>
                            {requests.length === 0
                              ? 'No requests yet. Switch to Hope Shelter to create one.'
                              : 'All active requests are balanced with no pending surplus.'}
                          </span>
                        </div>
                      )}
                    </section>

                    <section className="glass-card panel-card">
                      <div className="panel-head">
                        <div>
                          <h2>Ledger integrity</h2>
                          <p>Real-time stock conservation check</p>
                        </div>
                        <ShieldCheck
                          size={22}
                          className={ledger?.balanced ? 'text-cyan' : 'text-amber'}
                        />
                      </div>

                      <div className={`ledger-status-box ${ledger?.balanced ? 'balanced' : ledger ? 'warn' : ''}`}>
                        <strong>
                          {ledger ? (ledger.balanced ? 'Balanced' : 'Needs attention') : 'Loading…'}
                        </strong>
                        <p>Available stock equals physical stock minus reservations for every lot.</p>
                      </div>

                      {ledger?.errors?.map((e: Item, i: number) => (
                        <p key={i} className="ledger-err">
                          {e.reason}: {e.lotId || e.requestId}
                        </p>
                      ))}

                      {demoMode && (
                        <div className="inline-actions demo-controls">
                          <button
                            type="button"
                            className="btn-glass btn-sm"
                            onClick={() => void act('/demo/seed', 'POST', {})}
                          >
                            Seed demo data
                          </button>
                          <button
                            type="button"
                            className="btn-glass btn-sm"
                            onClick={() => {
                              if (window.confirm('Reset all synthetic demo data across all tables?')) {
                                void act('/demo/reset', 'POST', { confirm: true });
                              }
                            }}
                          >
                            Reset demo
                          </button>
                        </div>
                      )}
                    </section>
                  </div>
                </>
              )}

              {/* COLLECTION CENTRE (Coordinator inventory & donation verification) */}
              {(collectionCentre || coordinator) && tab === 'Collection Centre' && (
                <>
                  {(collectionCentre || demoMode) && (
                    <section className="glass-card panel-card">
                      <div className="panel-head">
                        <div>
                          <h2>Register donation</h2>
                          <p>Record reported incoming relief items. Registration does not make stock available.</p>
                        </div>
                        <span className="pill-tag amber">Reported Quantity</span>
                      </div>

                      <div className="winter-form">
                        {demoMode && coordinator && (
                          <label>
                            <span>Collection point</span>
                            <select value={point} onChange={(e) => setPoint(e.target.value)}>
                              <option value="CP-001">Madhapur · CP-001</option>
                              <option value="CP-002">Secunderabad · CP-002</option>
                            </select>
                          </label>
                        )}
                        <label>
                          <span>Item</span>
                          <select value={itemType} onChange={(e) => setItemType(e.target.value)}>
                            <option value="BLANKET">BLANKET</option>
                            <option value="JACKET">JACKET</option>
                          </select>
                        </label>
                        <label>
                          <span>Reported quantity</span>
                          <input
                            type="number"
                            min={1}
                            step={1}
                            value={quantity}
                            onChange={(e) => setQuantity(Number(e.target.value))}
                          />
                        </label>
                        <button
                          type="button"
                          className="btn-primary"
                          onClick={() => void act('/donations', 'POST', {
                            ...(demoMode && coordinator ? { collectionPointId: point } : {}),
                            itemType,
                            quantity,
                          })}
                        >
                          <PackageCheck size={16} /> Register donation
                        </button>
                      </div>
                    </section>
                  )}

                  {(collectionCentre || (coordinator && demoMode)) && (
                    <section className="glass-card panel-card">
                      <div className="panel-head">
                        <div>
                          <h2>Physical verification</h2>
                          <p>Only physically counted GOOD or FAIR items become available stock.</p>
                        </div>
                        <span className="pill-tag amber">Required Before Allocation</span>
                      </div>

                      {inventory.filter((lot) => lot.status === 'REGISTERED').length === 0 ? (
                        <div className="empty-state">
                          <PackageCheck size={24} />
                          <p>No registered lots are waiting for physical verification.</p>
                        </div>
                      ) : (
                        <div className="verification-list">
                          {inventory.filter((lot) => lot.status === 'REGISTERED').map((lot) => (
                            <div className="verification-row" key={lot.lotId}>
                              <div>
                                <b className="mono">{lot.lotId}</b>
                                <span>{lot.itemType} · {lot.collectionPointId} · reported {lot.registeredQty}</span>
                              </div>
                              <label>
                                <span>Physically counted</span>
                                <input
                                  type="number"
                                  min={1}
                                  max={Number(lot.registeredQty)}
                                  step={1}
                                  value={verificationQuantities[lot.lotId] ?? Number(lot.registeredQty)}
                                  onChange={(event) => setVerificationQuantities((current) => ({
                                    ...current,
                                    [lot.lotId]: Number(event.target.value),
                                  }))}
                                />
                              </label>
                              <label>
                                <span>Condition</span>
                                <select
                                  value={verificationConditions[lot.lotId] ?? 'GOOD'}
                                  onChange={(event) => setVerificationConditions((current) => ({
                                    ...current,
                                    [lot.lotId]: event.target.value as 'GOOD' | 'FAIR',
                                  }))}
                                >
                                  <option value="GOOD">GOOD</option>
                                  <option value="FAIR">FAIR</option>
                                </select>
                              </label>
                              <button
                                type="button"
                                className="btn-primary"
                                onClick={async () => {
                                  const reportedQuantity = Number(lot.registeredQty);
                                  const countedQuantity = verificationQuantities[lot.lotId] ?? reportedQuantity;
                                  if (
                                    !Number.isInteger(countedQuantity)
                                    || countedQuantity < 1
                                    || countedQuantity > reportedQuantity
                                  ) {
                                    setError(`Physically counted quantity must be a whole number between 1 and ${reportedQuantity}.`);
                                    return;
                                  }
                                  const verified = await act(`/donations/${lot.lotId}/verify`, 'POST', {
                                    quantity: countedQuantity,
                                    condition: verificationConditions[lot.lotId] ?? 'GOOD',
                                  });
                                  if (verified) {
                                    setVerificationQuantities((current) => {
                                      const next = { ...current };
                                      delete next[lot.lotId];
                                      return next;
                                    });
                                    setVerificationConditions((current) => {
                                      const next = { ...current };
                                      delete next[lot.lotId];
                                      return next;
                                    });
                                  }
                                }}
                              >
                                Verify physical stock
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </section>
                  )}

                  <section className="glass-card panel-card">
                    <div className="panel-head">
                      <div>
                        <h2>Verified lots</h2>
                        <p>Live inventory lots from DynamoDB</p>
                      </div>
                      <span className="count-pill">{inventory.length} lots</span>
                    </div>

                    {inventory.length === 0 ? (
                      <div className="empty-state">
                        <PackageCheck size={24} />
                        <p>No stock lots yet. Register and verify a donation above to populate inventory.</p>
                      </div>
                    ) : (
                      <div className="winter-table-wrap">
                        <table className="winter-table">
                          <thead>
                            <tr>
                              <th>Lot</th>
                              <th>Point</th>
                              <th>Item</th>
                              <th>Physical</th>
                              <th>Reserved</th>
                              <th>Available</th>
                              <th>Status</th>
                            </tr>
                          </thead>
                          <tbody>
                            {inventory.map((x) => (
                              <tr key={x.lotId}>
                                <td className="mono">{x.lotId}</td>
                                <td><span className="inline-icon"><MapPin size={12} /> {x.collectionPointId}</span></td>
                                <td><span className={`pill-tag ${x.itemType === 'BLANKET' ? 'cyan' : 'lavender'}`}>{x.itemType}</span></td>
                                <td><b>{x.physicalQty}</b></td>
                                <td>{x.reservedQty}</td>
                                <td className="text-amber"><b>{x.availableQty}</b></td>
                                <td><span className="pill-tag good">{x.status}</span></td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>
                </>
              )}

              {/* SHELTER NEW REQUEST FORM */}
              {shelter && tab === 'Requests' && (
                <section className="glass-card panel-card">
                  <div className="panel-head">
                    <div>
                      <h2>New shelter request</h2>
                      <p>Submit a versioned winter relief request for coordinator matching.</p>
                    </div>
                  </div>
                  <div className="winter-form">
                    <label>
                      <span>Item</span>
                      <select value={itemType} onChange={(e) => setItemType(e.target.value)}>
                        <option value="BLANKET">BLANKET</option>
                        <option value="JACKET">JACKET</option>
                      </select>
                    </label>
                    <label>
                      <span>Quantity</span>
                      <input
                        type="number"
                        min={1}
                        value={quantity}
                        onChange={(e) => setQuantity(Number(e.target.value))}
                      />
                    </label>
                    <label>
                      <span>Priority</span>
                      <select value={priority} onChange={(e) => setPriority(e.target.value)}>
                        <option value="NORMAL">NORMAL</option>
                        <option value="URGENT">URGENT</option>
                      </select>
                    </label>
                    <label className="form-notes">
                      <span>Notes</span>
                      <input
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="Optional delivery details"
                      />
                    </label>
                    <button
                      type="button"
                      className="btn-primary"
                      onClick={() => void act('/requests', 'POST', { itemType, quantity, priority, notes })}
                    >
                      Create request
                    </button>
                  </div>
                </section>
              )}

              {/* REQUESTS LIST */}
              {tab === 'Requests' && (
                <section className="glass-card panel-card">
                  <div className="panel-head">
                    <div>
                      <h2>{coordinator ? 'Shelter demand' : 'Your requests'}</h2>
                      <p>{coordinator ? 'Match available stock or release unpicked reservations.' : 'Track progress and edit quantities using optimistic versioning.'}</p>
                    </div>
                    <span className="count-pill">{requests.length}</span>
                  </div>

                  {requests.length === 0 ? (
                    <div className="empty-state">
                      <ClipboardList size={24} />
                      <p>No requests yet.</p>
                    </div>
                  ) : (
                    <div className="cards-stack">
                      {requests.map((r) => (
                        <article className="sub-card" key={r.requestId}>
                          <div className="sub-card-head">
                            <div>
                              <div className="title-row">
                                <b>{r.itemType} · {r.quantity} requested</b>
                                <span className={`pill-tag ${r.priority === 'URGENT' ? 'amber' : 'ice'}`}>
                                  {r.priority}
                                </span>
                              </div>
                              <small className="meta-line">
                                {r.requestId} · {r.shelterId} · version {r.version}
                              </small>
                            </div>
                            {coordinator && (
                              <button
                                type="button"
                                className="btn-glass btn-sm"
                                onClick={async () => {
                                  try {
                                    setMatch(await apiCall(`/requests/${r.requestId}/matches`, role));
                                  } catch (e) {
                                    setError((e as Error).message);
                                  }
                                }}
                              >
                                Find matches
                              </button>
                            )}
                          </div>

                          <ProgressBar data={r.progress} />

                          {shelter && (
                            <div className="inline-actions">
                              <label className="compact-label">
                                <span>Revised total</span>
                                <input
                                  type="number"
                                  min={0}
                                  id={`qty-${r.requestId}`}
                                  defaultValue={r.quantity}
                                />
                              </label>
                              <button
                                type="button"
                                className="btn-glass btn-sm"
                                onClick={() =>
                                  void act(`/requests/${r.requestId}`, 'PATCH', {
                                    quantity: Number(
                                      (document.getElementById(`qty-${r.requestId}`) as HTMLInputElement).value
                                    ),
                                    expectedVersion: r.version,
                                  })
                                }
                              >
                                Update need
                              </button>
                            </div>
                          )}

                          {coordinator &&
                            r.progress?.allocations
                              ?.filter((x: Item) => x.status === 'RESERVED')
                              .map((x: Item) => (
                                <div key={x.allocationId} className="inline-actions allocation-row">
                                  <span>
                                    Reserved <b>{x.quantity}</b> from <code className="mono">{x.lotId}</code>
                                  </span>
                                  <button
                                    type="button"
                                    className="btn-glass btn-sm"
                                    onClick={() => void act(`/allocations/${x.allocationId}/release`)}
                                  >
                                    Release unpicked
                                  </button>
                                </div>
                              ))}

                          {r.progress?.surplus > 0 && (
                            <div className="winter-alert error compact-alert">
                              <AlertTriangle size={15} />
                              <span>Surplus {r.progress.surplus}: coordinator must complete or redirect a whole delivery.</span>
                            </div>
                          )}
                        </article>
                      ))}
                    </div>
                  )}
                </section>
              )}

              {/* COORDINATOR MATCH PROPOSALS */}
              {coordinator && tab === 'Requests' && match && (
                <section className="glass-card panel-card match-highlight">
                  <div className="panel-head">
                    <div>
                      <h2>Suggested matches · {match.requestId}</h2>
                      <p>Deterministic matching using synthetic collection-point distances.</p>
                    </div>
                    <button type="button" className="btn-glass btn-sm" onClick={() => setMatch(null)}>
                      Close
                    </button>
                  </div>

                  {match.proposals?.length ? (
                    <div className="list-stack">
                      {match.proposals.map((p: Item) => (
                        <div className="list-row" key={p.lotId}>
                          <div>
                            <b className="mono">{p.lotId}</b>
                            <small>
                              {p.quantity} units · {p.distanceKm == null ? 'Distance not configured' : `${p.distanceKm} km (seeded)`}
                            </small>
                          </div>
                          <button
                            type="button"
                            className="btn-primary btn-sm"
                            onClick={() =>
                              void act(`/requests/${match.requestId}/allocate`, 'POST', {
                                lotId: p.lotId,
                                quantity: p.quantity,
                                expectedVersion: requests.find((x) => x.requestId === match.requestId)?.version,
                                idempotencyKey: crypto.randomUUID(),
                              })
                            }
                          >
                            Approve allocation
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="muted-copy">No compatible verified lots available right now.</p>
                  )}
                  <p className="muted-copy">Unmatched quantity: <b>{match.unmatchedQty}</b></p>
                </section>
              )}

              {/* TASKS */}
              {tab === 'Tasks' && (
                <section className="glass-card panel-card">
                  <div className="panel-head">
                    <div>
                      <h2>{volunteer ? 'Available and assigned tasks' : 'Pickup tasks'}</h2>
                      <p>{volunteer ? 'Touch-friendly runner workflow: claim, confirm pickup, and launch transit.' : 'Monitor volunteer claims and pickup readiness.'}</p>
                    </div>
                    <span className="count-pill">{tasks.length}</span>
                  </div>

                  {tasks.length === 0 ? (
                    <div className="empty-state">
                      <Truck size={24} />
                      <p>No tasks yet.</p>
                    </div>
                  ) : (
                    <div className="cards-stack">
                      {tasks.map((t) => (
                        <article className="sub-card" key={t.taskId}>
                          <div className="sub-card-head">
                            <div>
                              <div className="title-row">
                                <b>{t.quantity} units · {t.collectionPointId} → {t.shelterId}</b>
                                <span className={`pill-tag ${t.status === 'AVAILABLE' ? 'amber' : 'cyan'}`}>
                                  {t.status}
                                </span>
                              </div>
                              <small className="meta-line">
                                {t.taskId} {t.volunteerId ? `· ${t.volunteerId}` : ''}
                              </small>
                            </div>
                            <div className="task-action-group">
                              {volunteer && t.status === 'AVAILABLE' && (
                                <button type="button" className="btn-primary touch-btn" onClick={() => void act(`/tasks/${t.taskId}/claim`)}>
                                  Claim
                                </button>
                              )}
                              {volunteer && t.status === 'CLAIMED' && (
                                <button type="button" className="btn-primary touch-btn" onClick={() => void act(`/tasks/${t.taskId}/pickup`)}>
                                  Confirm pickup
                                </button>
                              )}
                              {volunteer && t.status === 'PICKED_UP' && (
                                <button type="button" className="btn-primary touch-btn" onClick={() => void act(`/deliveries/${t.deliveryId}/transit`)}>
                                  Start transit
                                </button>
                              )}
                            </div>
                          </div>
                          {volunteer && t.status === 'PICKED_UP' && (
                            <p className="muted-copy">Refresh after transit to see the next delivery action.</p>
                          )}
                          {volunteer && t.status === 'CLAIMED' && (
                            <p className="muted-copy">Check physical quantity at the collection point before confirming pickup.</p>
                          )}
                        </article>
                      ))}
                    </div>
                  )}
                </section>
              )}

              {/* DELIVERIES */}
              {(tab === 'Tasks' || tab === 'Deliveries') &&
                deliveries.map((d: Item) => (
                  <section className="glass-card panel-card delivery-card" key={d.deliveryId}>
                    <div className="sub-card-head">
                      <div>
                        <div className="title-row">
                          <h2>Delivery {d.deliveryId}</h2>
                          <span className={`pill-tag ${d.status === 'ACCEPTED' ? 'good' : d.status === 'IN_TRANSIT' ? 'amber' : 'ice'}`}>
                            {d.status}
                          </span>
                        </div>
                        <p className="meta-line">
                          <b>{d.quantity} units</b> · destination <b>{d.destinationShelterId}</b>
                        </p>
                      </div>

                      <div className="task-action-group">
                        {volunteer && d.status === 'IN_TRANSIT' && (
                          <button type="button" className="btn-primary touch-btn" onClick={() => void act(`/deliveries/${d.deliveryId}/complete`)}>
                            Mark delivered
                          </button>
                        )}
                        {(volunteer || coordinator) && (d.status === 'IN_TRANSIT' || d.status === 'DELIVERED_PENDING_CONFIRMATION') && (
                          <button
                            type="button"
                            className="btn-glass btn-sm"
                            onClick={() => void act(`/deliveries/${d.deliveryId}/return`, 'POST', { reason: 'Returned to collection point' })}
                          >
                            Initiate return
                          </button>
                        )}
                        {shelter && d.status === 'DELIVERED_PENDING_CONFIRMATION' && (
                          <button
                            type="button"
                            className="btn-primary touch-btn"
                            onClick={() => void act(`/deliveries/${d.deliveryId}/confirm`, 'POST', { acceptedQty: d.quantity })}
                          >
                            Confirm receipt
                          </button>
                        )}
                        {coordinator && d.status === 'IN_TRANSIT' && (
                          <>
                            <label className="compact-label">
                              <span>Redirect to compatible need</span>
                              <select
                                value={redirectTargets[d.deliveryId] || ''}
                                onChange={(event) =>
                                  setRedirectTargets((current) => ({
                                    ...current,
                                    [d.deliveryId]: event.target.value,
                                  }))
                                }
                              >
                                <option value="">Select a shelter request</option>
                                {compatibleRedirectRequests(d).map((request) => (
                                  <option key={request.requestId} value={request.requestId}>
                                    {request.shelterId} · {request.itemType} · {request.requestId}
                                  </option>
                                ))}
                              </select>
                            </label>
                            <button
                              type="button"
                              className="btn-glass btn-sm"
                              disabled={!compatibleRedirectRequests(d).some(
                                (request) => request.requestId === redirectTargets[d.deliveryId]
                              )}
                              onClick={() => {
                                const target = compatibleRedirectRequests(d).find(
                                  (request) => request.requestId === redirectTargets[d.deliveryId]
                                );
                                if (target) {
                                  void act(`/deliveries/${d.deliveryId}/redirect`, 'POST', {
                                    shelterId: target.shelterId,
                                    destinationRequestId: target.requestId,
                                  });
                                }
                              }}
                            >
                              Redirect delivery
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                    {coordinator && d.status === 'RETURN_PENDING' && (
                      <div className="inline-actions allocation-row">
                        <label className="compact-label">
                          <span>Returned qty</span>
                          <input type="number" min={0} max={d.quantity} defaultValue={d.quantity} id={`ret-qty-${d.deliveryId}`} />
                        </label>
                        <label className="compact-label">
                          <span>Condition</span>
                          <select defaultValue="GOOD" id={`ret-cond-${d.deliveryId}`}>
                            <option value="GOOD">GOOD (restore stock)</option>
                            <option value="FAIR">FAIR (restore stock)</option>
                            <option value="DAMAGED">DAMAGED (do not restore)</option>
                          </select>
                        </label>
                        <button
                          type="button"
                          className="btn-primary btn-sm"
                          onClick={() =>
                            void act(`/deliveries/${d.deliveryId}/return/verify`, 'POST', {
                              returnedQty: Number((document.getElementById(`ret-qty-${d.deliveryId}`) as HTMLInputElement).value),
                              condition: (document.getElementById(`ret-cond-${d.deliveryId}`) as HTMLSelectElement).value,
                            })
                          }
                        >
                          Verify physical return
                        </button>
                      </div>
                    )}
                    {d.status === 'RETURN_PENDING' && !coordinator && (
                      <p className="muted-copy">Pending physical return verification at collection point — stock is not restored until verified.</p>
                    )}
                  </section>
                ))}

              {tab === 'Deliveries' && deliveries.length === 0 && (
                <section className="glass-card panel-card">
                  <div className="empty-state">
                    <Compass size={24} />
                    <p>No deliveries yet for this shelter.</p>
                  </div>
                </section>
              )}

              {/* ACTIVITY AUDIT LOG */}
              {coordinator && tab === 'Activity' && (
                <section className="glass-card panel-card">
                  <div className="panel-head">
                    <div>
                      <h2>Audit events</h2>
                      <p>Immutable chronological record of every relief transaction.</p>
                    </div>
                    <span className="count-pill">{events.length} events</span>
                  </div>

                  {events.length === 0 ? (
                    <div className="empty-state">
                      <Activity size={24} />
                      <p>No events yet.</p>
                    </div>
                  ) : (
                    <div className="list-stack">
                      {events.map((e) => (
                        <div className="list-row event-row" key={e.eventId}>
                          <div className="event-main">
                            <span className="pill-tag cyan">{e.eventType}</span>
                            <code className="mono">{e.entityId}</code>
                          </div>
                          <small className="mono muted-copy">{e.timestamp}</small>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              )}
            </motion.div>
          </AnimatePresence>
        </div>

        <footer className="workspace-footer">
          <span>BLANKET RUN · GET WARMTH WHERE IT'S NEEDED.</span>
          <span>{demoMode ? 'Synthetic demo workspace · API live data' : 'Authenticated workspace · API live data'}</span>
        </footer>
      </main>
    </div>
  );
}

function MetricCard({
  title,
  value,
  accent,
  hint,
  garment,
}: {
  title: string;
  value: number | null | undefined;
  accent: 'cyan' | 'lavender' | 'amber' | 'ice';
  hint: string;
  garment?: 'blanket' | 'jacket';
}) {
  return (
    <motion.section
      className={`glass-card metric-card accent-${accent}`}
      whileHover={{ y: -4, scale: 1.01 }}
      transition={{ duration: 0.2 }}
    >
      <div className="metric-card-body">
        <span className="metric-label">{title}</span>
        <strong className="metric-value">
          <AnimatedCounter value={value} />
        </strong>
        <span className="metric-hint">{hint}</span>
      </div>
      {garment && (
        <div className="metric-garment-decor" aria-hidden="true">
          <WinterGarmentArt kind={garment} />
        </div>
      )}
    </motion.section>
  );
}

function ProgressBar({ data }: { data: Item }) {
  if (!data) return null;
  const parts: [string, number, string][] = [
    ['Accepted', Number(data.accepted || 0), 'accepted'],
    ['In transit', Number(data.inTransit || 0), 'in-transit'],
    ['Reserved', Number(data.reserved || 0), 'reserved'],
    ['Unallocated', Number(data.unallocated || 0), 'unallocated'],
  ];
  const total = Math.max(1, Number(data.requested || 0));
  return (
    <div className="winter-progress">
      <div className="winter-progress-track">
        {parts.map(([name, value, cls]) => (
          <div
            key={name}
            style={{ width: `${Math.min(100, (100 * value) / total)}%` }}
            className={`winter-progress-seg ${cls}`}
            title={`${name}: ${value}`}
          />
        ))}
      </div>
      <div className="winter-progress-legend">
        {parts.map(([name, value, cls]) => (
          <span key={name}>
            <i className={`dot ${cls}`} />
            {name}: <b>{value}</b>
          </span>
        ))}
        <span className="legend-total">Total: <b>{data.requested}</b></span>
      </div>
    </div>
  );
}
