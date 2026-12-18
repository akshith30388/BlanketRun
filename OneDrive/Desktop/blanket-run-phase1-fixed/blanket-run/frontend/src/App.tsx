import { useState } from 'react';
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from 'framer-motion';
import type { Role } from './api';
import { WinterBackground } from './components/WinterBackground';
import { LandingPage } from './components/LandingPage';
import { Workspace } from './components/Workspace';
import './styles.css';

function App() {
  const prefersReduced = useReducedMotion();
  const [view, setView] = useState<'landing' | 'workspace'>('landing');
  const [role, setRole] = useState<Role>('coordinator');
  const [initialTab, setInitialTab] = useState<string | undefined>('Overview');

  const handleStart = (nextRole?: Role, tab?: string) => {
    if (nextRole) setRole(nextRole);
    setInitialTab(tab);
    setView('workspace');
    window.scrollTo({ top: 0, behavior: prefersReduced ? 'auto' : 'smooth' });
  };

  const handleRoleChange = (nextRole: Role, tab?: string) => {
    setRole(nextRole);
    setInitialTab(tab);
  };

  return (
    <MotionConfig reducedMotion="user">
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
                <LandingPage onStart={handleStart} />
              </motion.div>
            ) : (
              <motion.div
                key="workspace"
                initial={prefersReduced ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={prefersReduced ? undefined : { opacity: 0 }}
                transition={{ duration: 0.35 }}
              >
                <Workspace
                  role={role}
                  onRoleChange={handleRoleChange}
                  initialTab={initialTab}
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
    </MotionConfig>
  );
}

export default App;
