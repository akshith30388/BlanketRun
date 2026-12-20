import { motion, useReducedMotion } from 'framer-motion';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  PackageCheck,
  ShieldCheck,
  Sparkles,
  Truck,
  Users,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { WinterGarment, type GarmentKind } from './WinterGarment';
import type { Role } from '../api';

interface LandingPageProps {
  onStart: (role?: Role, initialTab?: string) => void;
  demoMode: boolean;
  authenticated: boolean;
  hasRole: boolean;
  authConfigured: boolean;
  authError: string;
  onSignIn: () => void;
  onSignOut: () => void;
}

const STEPS = [
  {
    icon: PackageCheck,
    step: '01',
    title: 'Register & Verify',
    desc: 'Collection centres inspect every blanket and jacket before it enters verified inventory.',
  },
  {
    icon: Building2,
    step: '02',
    title: 'Match Shelter Need',
    desc: 'Shelters publish live versioned requests; coordinators approve atomic stock allocations.',
  },
  {
    icon: Truck,
    step: '03',
    title: 'Volunteer Dispatch',
    desc: 'Field runners claim pickup tasks, confirm handover, and update live transit progress.',
  },
  {
    icon: CheckCircle2,
    step: '04',
    title: 'Confirmed Receipt',
    desc: 'Shelters confirm received quantities and every movement balances on the audit ledger.',
  },
];

const SHOWCASE_ITEMS: { kind: GarmentKind; title: string; subtitle: string; tracked: string }[] = [
  { kind: 'blanket', title: 'Wool Blanket', subtitle: 'Thermal heavy-knit protection for sub-zero nights.', tracked: 'Tracked item type: BLANKET' },
  { kind: 'jacket', title: 'Parka Jacket', subtitle: 'Insulated weather-resistant outerwear for adults and youth.', tracked: 'Tracked item type: JACKET' },
  { kind: 'sweater', title: 'Cable-Knit Sweater', subtitle: 'Soft breathable wool layering for everyday warmth.', tracked: 'Illustrative winter essential' },
  { kind: 'scarf', title: 'Knitted Scarf', subtitle: 'Wind-blocking knit wraps prepared for cold commutes.', tracked: 'Illustrative winter essential' },
  { kind: 'gloves', title: 'Insulated Gloves', subtitle: 'Warm fleece-lined gloves designed for frosty mornings.', tracked: 'Illustrative winter essential' },
  { kind: 'cap', title: 'Woollen Cap', subtitle: 'Ribbed thermal beanies that retain vital body heat.', tracked: 'Illustrative winter essential' },
];

export function LandingPage({
  onStart,
  demoMode,
  authenticated,
  hasRole,
  authConfigured,
  authError,
  onSignIn,
  onSignOut,
}: LandingPageProps) {
  const prefersReduced = useReducedMotion();

  const scrollToHowItWorks = () => {
    const el = document.getElementById('how-it-works');
    el?.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth' });
  };

  return (
    <div className="landing-page">
      <header className="landing-nav">
        <BrandLogo onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} />
        <nav className="landing-nav-links" aria-label="Landing navigation">
          <button type="button" className="nav-ghost" onClick={scrollToHowItWorks}>
            How it works
          </button>
          <button
            type="button"
            className="nav-ghost"
            onClick={() => document.getElementById('collection-showcase')?.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth' })}
          >
            Essentials
          </button>
          {authenticated && hasRole ? (
            <button type="button" className="btn-primary btn-sm" onClick={() => onStart()}>
              Open Workspace <ArrowRight size={14} />
            </button>
          ) : authenticated && !demoMode ? (
            <button type="button" className="nav-ghost" onClick={onSignOut}>Sign out</button>
          ) : demoMode ? (
            <button type="button" className="btn-primary btn-sm" onClick={() => onStart('coordinator', 'Overview')}>
              Open Demo <ArrowRight size={14} />
            </button>
          ) : (
            <button type="button" className="btn-primary btn-sm" onClick={onSignIn}>
              Sign in <ArrowRight size={14} />
            </button>
          )}
          {authenticated && !demoMode && (
            <button type="button" className="nav-ghost" onClick={onSignOut}>Sign out</button>
          )}
        </nav>
      </header>

      <section className="hero-section">
        <motion.div
          className="hero-copy"
          initial={prefersReduced ? false : { opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, ease: 'easeOut' }}
        >
          <span className="hero-pill">
            <Sparkles size={13} /> Winter Relief Logistics · {demoMode ? 'Synthetic Demo' : 'Secure Network'}
          </span>
          <h1 className="hero-title">
            Every Blanket
            <span className="hero-title-accent"> Brings Warmth.</span>
          </h1>
          <p className="hero-subtitle">
            Connecting donations, volunteers and shelters to deliver warmth where it matters most.
          </p>
          <div className="hero-cta-row">
            <motion.button
              type="button"
              className="btn-primary btn-lg"
              whileHover={prefersReduced ? undefined : { y: -2, scale: 1.02 }}
              whileTap={prefersReduced ? undefined : { scale: 0.98 }}
              onClick={() => onStart(demoMode ? 'coordinator' : undefined, 'Overview')}
            >
              Start Helping <ArrowRight size={17} />
            </motion.button>
            <motion.button
              type="button"
              className="btn-glass btn-lg"
              whileHover={prefersReduced ? undefined : { y: -2 }}
              whileTap={prefersReduced ? undefined : { scale: 0.98 }}
              onClick={scrollToHowItWorks}
            >
              Explore How It Works
            </motion.button>
          </div>
          <div className="hero-trust-strip">
            <span><ShieldCheck size={14} /> Verified inventory ledger</span>
            <span><Users size={14} /> {demoMode ? 'Role-based demo workspaces' : 'Role-based secure workspaces'}</span>
            <span><Truck size={14} /> Atomic pickup &amp; receipt flow</span>
          </div>
        </motion.div>

        <div className="hero-visual" aria-label="3D winter relief clothing composition">
          <div className="hero-orbit-ring" aria-hidden="true" />
          <div className="hero-amber-halo" aria-hidden="true" />
          <WinterGarment kind="hero" size="hero" lazy={false} floatDelay={0} className="hero-main-object" />
          <div className="hero-floating-mini mini-scarf" aria-hidden="true">
            <WinterGarment kind="scarf" size="sm" floatDelay={0.9} lazy={false} />
          </div>
          <div className="hero-floating-mini mini-gloves" aria-hidden="true">
            <WinterGarment kind="gloves" size="sm" floatDelay={1.6} lazy={false} />
          </div>
          <div className="hero-floating-mini mini-cap" aria-hidden="true">
            <WinterGarment kind="cap" size="sm" floatDelay={2.2} lazy={false} />
          </div>
          <div className="hero-caption-chip">
            <span className="warm-dot" /> Decorative 3D preview · Live stock inside workspace
          </div>
        </div>
      </section>

      <section id="how-it-works" className="landing-section">
        <motion.div
          className="section-header"
          initial={prefersReduced ? false : { opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 0.6 }}
        >
          <span className="eyebrow">HOW IT WORKS</span>
          <h2>One transparent chain of warmth</h2>
          <p>Every donated item moves through verified, transactional steps from collection centre to shelter receipt.</p>
        </motion.div>

        <div className="steps-grid">
          {STEPS.map((item, idx) => {
            const Icon = item.icon;
            return (
              <motion.article
                key={item.step}
                className="glass-card step-card"
                initial={prefersReduced ? false : { opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.5, delay: idx * 0.08 }}
                whileHover={prefersReduced ? undefined : { y: -5 }}
              >
                <div className="step-top">
                  <span className="step-icon"><Icon size={20} /></span>
                  <span className="step-number">{item.step}</span>
                </div>
                <h3>{item.title}</h3>
                <p>{item.desc}</p>
              </motion.article>
            );
          })}
        </div>
      </section>

      <section id="collection-showcase" className="landing-section">
        <motion.div
          className="section-header"
          initial={prefersReduced ? false : { opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 0.6 }}
        >
          <span className="eyebrow">WINTER RELIEF ESSENTIALS</span>
          <h2>Crafted for cold-weather dignity</h2>
          <p>Illustrative 3D renders representing winter relief essentials. Actual inventory counts are loaded live from the API.</p>
        </motion.div>

        <div className="showcase-grid">
          {SHOWCASE_ITEMS.map((item, idx) => (
            <motion.article
              key={item.kind}
              className="glass-card showcase-card"
              initial={prefersReduced ? false : { opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.15 }}
              transition={{ duration: 0.5, delay: idx * 0.06 }}
              whileHover={prefersReduced ? undefined : { y: -6 }}
            >
              <div className="showcase-media">
                <WinterGarment kind={item.kind} size="md" floatDelay={idx * 0.4} lazy={true} />
              </div>
              <div className="showcase-copy">
                <h3>{item.title}</h3>
                <p>{item.subtitle}</p>
                <span className="showcase-tag">{item.tracked}</span>
              </div>
            </motion.article>
          ))}
        </div>
      </section>

      {demoMode && <section className="landing-section">
        <motion.div
          className="glass-card role-launch-band"
          initial={prefersReduced ? false : { opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.6 }}
        >
          <div className="role-launch-header">
            <span className="eyebrow">DEMO WORKSPACES</span>
            <h2>Step into any role in the relief network</h2>
            <p>Explore the live local API through coordinator, collection centre, shelter, or volunteer demo identities.</p>
          </div>
          <div className="role-launch-grid">
            <button type="button" className="role-tile" onClick={() => onStart('coordinator', 'Overview')}>
              <span className="role-tile-icon ice"><ShieldCheck size={20} /></span>
              <b>Coordinator</b>
              <small>Command overview, matching &amp; ledger</small>
            </button>
            <button type="button" className="role-tile" onClick={() => onStart('collection-centre', 'Collection Centre')}>
              <span className="role-tile-icon amber"><PackageCheck size={20} /></span>
              <b>Collection Centre</b>
              <small>Register, verify &amp; inspect stock lots</small>
            </button>
            <button type="button" className="role-tile" onClick={() => onStart('shelter-hope', 'Requests')}>
              <span className="role-tile-icon lavender"><Building2 size={20} /></span>
              <b>Hope Shelter</b>
              <small>Create requests &amp; confirm receipts</small>
            </button>
            <button type="button" className="role-tile" onClick={() => onStart('volunteer-ava', 'Tasks')}>
              <span className="role-tile-icon cyan"><Truck size={20} /></span>
              <b>Volunteer Runner</b>
              <small>Claim pickups &amp; deliver warmth</small>
            </button>
          </div>
        </motion.div>
      </section>}

      {!demoMode && (
        <section className="landing-section">
          <div className="glass-card auth-status-card">
            {!authConfigured ? (
              <>
                <h2>Secure sign-in is not configured</h2>
                <p>Set the public Cognito user-pool and app-client IDs in the frontend build environment.</p>
              </>
            ) : authenticated && !hasRole ? (
              <>
                <h2>Your account is awaiting a workspace role</h2>
                <p>An administrator must assign exactly one role before this account can access relief data.</p>
                <button type="button" className="btn-glass btn-sm" onClick={onSignOut}>Sign out</button>
              </>
            ) : authenticated ? (
              <>
                <h2>Your secure workspace is ready</h2>
                <p>Continue to your assigned workspace. Permissions are enforced by the API.</p>
                <button type="button" className="btn-primary btn-sm" onClick={() => onStart()}>Open workspace</button>
              </>
            ) : (
              <>
                <h2>Access the relief network</h2>
                <p>Create an account or sign in. A network administrator assigns your role after email verification.</p>
                <button type="button" className="btn-primary btn-sm" onClick={onSignIn}>Sign in or create account</button>
              </>
            )}
            {authError && <p className="winter-alert error" role="alert">{authError}</p>}
          </div>
        </section>
      )}

      <footer className="landing-footer">
        <BrandLogo compact onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} />
        <span>
          {demoMode
            ? "Get warmth where it's needed. · Synthetic demo data — no live relief operations"
            : "Get warmth where it's needed. · Authenticated relief network"}
        </span>
      </footer>
    </div>
  );
}
