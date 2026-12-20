import { useState } from 'react';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { startCognitoLogin } from '../auth';

interface AuthPageProps {
  onBack: () => void;
  authError: string;
}

export function AuthPage({ onBack, authError }: AuthPageProps) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function continueToCognito() {
    setBusy(true);
    setError('');
    try {
      await startCognitoLogin();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not start secure sign-in.');
      setBusy(false);
    }
  }

  return (
    <main className="auth-page">
      <button type="button" className="btn-glass btn-sm auth-back" onClick={onBack}>
        <ArrowLeft size={15} /> Back to Blanket Run
      </button>
      <section className="glass-card auth-card" aria-labelledby="auth-title">
        <div className="auth-mark"><ShieldCheck size={24} /></div>
        <span className="eyebrow">BLANKET RUN · SECURE ACCESS</span>
        <h1 id="auth-title">Sign in securely</h1>
        <p className="auth-description">
          Continue to Cognito managed login to sign in, create and verify an account, reset a password,
          or complete multi-factor authentication.
        </p>
        {(error || authError) && (
          <div className="winter-alert error" role="alert">{error || authError}</div>
        )}
        <button
          type="button"
          className="btn-primary auth-submit"
          onClick={() => void continueToCognito()}
          disabled={busy}
        >
          {busy ? 'Opening secure sign-in…' : 'Continue to secure sign-in'}
        </button>
        <p className="auth-description">
          New accounts need an administrator-assigned role and organization before they can use the workspace.
        </p>
      </section>
    </main>
  );
}
