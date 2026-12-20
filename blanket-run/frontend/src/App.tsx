import { lazy, Suspense, useEffect, useState } from 'react';
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from 'framer-motion';
import { COGNITO_CONFIGURED, DEMO_BUILD, getCurrentIdentity, signOutCurrentIdentity } from './auth';
import { getBackendMode } from './api';
import type { Role } from './api';
import { WinterBackground } from './components/WinterBackground';
import './styles.css';

const LandingPage = lazy(() => import('./components/LandingPage').then((module) => ({ default: module.LandingPage })));
const AuthPage = lazy(() => import('./components/AuthPage').then((module) => ({ default: module.AuthPage })));
const Workspace = lazy(() => import('./components/Workspace').then((module) => ({ default: module.Workspace })));

function App() {
  const prefersReduced = useReducedMotion();
  const reauthenticationRequested = new URLSearchParams(window.location.search).get('reauth') === '1';
  const [view, setView] = useState<'landing' | 'auth' | 'workspace' | 'access-denied'>(
    reauthenticationRequested ? 'auth' : 'landing'
  );
  const [role, setRole] = useState<Role | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [demoMode, setDemoMode] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState(
    reauthenticationRequested ? 'Your session expired. Sign in again to continue.' : ''
  );
  const [accessDeniedMessage, setAccessDeniedMessage] = useState('');
  const [initialTab, setInitialTab] = useState<string | undefined>('Overview');

  useEffect(() => {
    let active = true;
    async function restoreSession() {
      try {
        const backendDemoMode = await getBackendMode();
        if (!active) return;
        if (backendDemoMode !== DEMO_BUILD) {
          setAuthError('The frontend build mode does not match the backend demo mode.');
          return;
        }
        setDemoMode(backendDemoMode);
        if (backendDemoMode) {
          setRole('coordinator');
          return;
        }
        if (!COGNITO_CONFIGURED) {
          setAuthError('Cognito sign-in is not configured for this application.');
          return;
        }
        const identity = await getCurrentIdentity();
        if (!active) return;
        if (identity) {
          setUserId(identity.userId);
          setRole(identity.role);
          if (identity.role) setView('workspace');
          else setAuthError('Your account has no assigned application role. Contact an administrator.');
        }
      } catch (error: unknown) {
        if (active) {
          setAuthError(error instanceof Error ? error.message : 'Could not restore your sign-in session.');
        }
      } finally {
        if (active) setAuthReady(true);
      }
    }
    void restoreSession();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    function handleApiAuthorizationFailure(event: Event) {
      const { status, message } = (event as CustomEvent<{ status: 401 | 403; message: string }>).detail;
      if (status === 401) {
        setUserId(null);
        setRole(null);
        setAuthError(message || 'Your session expired. Sign in again to continue.');
        setView('auth');
        if (!demoMode) {
          void signOutCurrentIdentity(true).catch((error: unknown) => {
            setAuthError(error instanceof Error ? error.message : 'Could not clear the expired session.');
          });
        }
      } else {
        setAccessDeniedMessage(message || 'Your account is not authorized to perform this action.');
        setView('access-denied');
      }
    }
    window.addEventListener('blanket-run:api-auth', handleApiAuthorizationFailure);
    return () => window.removeEventListener('blanket-run:api-auth', handleApiAuthorizationFailure);
  }, [demoMode]);

  const handleSignOut = async () => {
    if (demoMode) {
      setRole(null);
      setView('landing');
      setAuthError('');
      return;
    }
    try {
      await signOutCurrentIdentity();
      setUserId(null);
      setRole(null);
      setView('landing');
      setAuthError('');
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'Could not sign out.');
    }
  };

  const handleStart = (nextRole?: Role, tab?: string) => {
    if (demoMode && nextRole) setRole(nextRole);
    if (!demoMode && (!role || !userId)) {
      setAuthError('');
      setView(COGNITO_CONFIGURED ? 'auth' : 'landing');
      return;
    }
    setInitialTab(tab);
    setView(role || demoMode ? 'workspace' : 'landing');
    window.scrollTo({ top: 0, behavior: prefersReduced ? 'auto' : 'smooth' });
  };

  const handleRoleChange = (nextRole: Role, tab?: string) => {
    if (!demoMode) return;
    setRole(nextRole);
    setInitialTab(tab);
  };

  if (!authReady) {
    return <div className="auth-loading" role="status">Restoring your secure session…</div>;
  }

  return (
    <MotionConfig reducedMotion="user">
      <Suspense fallback={<div className="auth-loading" role="status">Loading secure workspace…</div>}>
        <div className="app-root">
          <WinterBackground />
          <div className="app-layer">
            <AnimatePresence mode="wait">
            {view === 'landing' ? (
              <motion.div
                key="landing"
                initial={prefersReduced ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={prefersReduced ? undefined : { opacity: 0 }}
                transition={{ duration: 0.35 }}
              >
                <LandingPage
                  onStart={handleStart}
                  demoMode={demoMode}
                  authenticated={Boolean(userId)}
                  hasRole={Boolean(role)}
                  authConfigured={COGNITO_CONFIGURED}
                  authError={authError}
                  onSignIn={() => {
                    setAuthError('');
                    setView('auth');
                  }}
                  onSignOut={() => void handleSignOut()}
                />
              </motion.div>
            ) : view === 'auth' ? (
              <motion.div
                key="auth"
                initial={prefersReduced ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={prefersReduced ? undefined : { opacity: 0 }}
                transition={{ duration: 0.35 }}
              >
                {COGNITO_CONFIGURED ? (
                  <AuthPage onBack={() => setView('landing')} authError={authError} />
                ) : (
                  <LandingPage
                    onStart={handleStart}
                    demoMode={demoMode}
                    authenticated={Boolean(userId)}
                    hasRole={Boolean(role)}
                    authConfigured={false}
                    authError={authError}
                    onSignIn={() => setView('landing')}
                    onSignOut={() => void handleSignOut()}
                  />
                )}
              </motion.div>
            ) : view === 'access-denied' ? (
              <motion.main
                key="access-denied"
                className="auth-page"
                initial={prefersReduced ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={prefersReduced ? undefined : { opacity: 0 }}
                transition={{ duration: 0.35 }}
              >
                <section className="glass-card auth-card" aria-labelledby="access-denied-title">
                  <span className="eyebrow">BLANKET RUN · ACCESS CONTROL</span>
                  <h1 id="access-denied-title">Access denied</h1>
                  <p className="auth-description">{accessDeniedMessage}</p>
                  <button type="button" className="btn-primary auth-submit" onClick={() => void handleSignOut()}>
                    Sign out
                  </button>
                </section>
              </motion.main>
            ) : (
              <motion.div
                key="workspace"
                initial={prefersReduced ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={prefersReduced ? undefined : { opacity: 0 }}
                transition={{ duration: 0.35 }}
              >
                <Workspace
                  role={role || 'coordinator'}
                  demoMode={demoMode}
                  onRoleChange={handleRoleChange}
                  initialTab={initialTab}
                  onSignOut={() => void handleSignOut()}
                  onBackToLanding={() => {
                    setView('landing');
                    window.scrollTo({ top: 0, behavior: prefersReduced ? 'auto' : 'smooth' });
                  }}
                />
              </motion.div>
            )}
            </AnimatePresence>
          </div>
        </div>
      </Suspense>
    </MotionConfig>
  );
}

export default App;
