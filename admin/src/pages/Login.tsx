import { useState, type FormEvent } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { Spinner } from '../components/States';

export function Login() {
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const err = await signIn(email, password);
    setBusy(false);
    if (err) setError(err);
  };

  return (
    <div className="center-screen">
      <form className="card auth-card" onSubmit={submit}>
        <div className="auth-brand">
          <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" width={44} height={44} />
          <div>
            <h2>WB BusTime Admin</h2>
            <p className="muted">Sign in to manage timetables</p>
          </div>
        </div>
        {error && <div className="alert alert-error">{error}</div>}
        <label className="field">
          <span>Email</span>
          <input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
        </label>
        <label className="field">
          <span>Password</span>
          <input
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </label>
        <button className="btn btn-primary btn-block" disabled={busy}>
          {busy && <Spinner small />} Sign in
        </button>
        <p className="muted small">
          The admin account is set with the <code>ADMIN_EMAIL</code> / <code>ADMIN_PASSWORD</code> Worker secrets.
        </p>
      </form>
    </div>
  );
}
