import { useAuth } from '../auth/AuthProvider';
import { useToast } from '../components/Toast';

export function NotAdmin() {
  const { session, signOut, recheck, status, error } = useAuth();
  const toast = useToast();
  const email = session?.user.email ?? 'you@example.com';
  const sql = `insert into public.admins (user_id, email)
select id, email from auth.users where email = '${email.replace(/'/g, "''")}';`;

  return (
    <div className="center-screen">
      <div className="card auth-card wide">
        <h2>{status === 'error' ? 'Could not verify admin access' : 'Not an admin'}</h2>
        {status === 'error' ? (
          <div className="alert alert-error">{error}</div>
        ) : (
          <p>
            You are signed in as <strong>{email}</strong>, but this account is not listed in <code>public.admins</code>.
          </p>
        )}
        <p>To grant access, run this in Supabase Dashboard → SQL Editor:</p>
        <pre className="code">{sql}</pre>
        <div className="row gap">
          <button
            className="btn"
            onClick={() => {
              void navigator.clipboard?.writeText(sql).then(() => toast.success('SQL copied'));
            }}
          >
            Copy SQL
          </button>
          <button className="btn btn-primary" onClick={recheck}>
            I've run it — check again
          </button>
          <span className="spacer" />
          <button className="btn" onClick={() => void signOut()}>
            Log out
          </button>
        </div>
      </div>
    </div>
  );
}
