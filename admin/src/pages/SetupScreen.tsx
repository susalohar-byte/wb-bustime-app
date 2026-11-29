export function SetupScreen() {
  return (
    <div className="center-screen">
      <div className="card auth-card wide">
        <div className="auth-brand">
          <img src="/favicon.svg" alt="" width={44} height={44} />
          <div>
            <h2>WB BusTime Admin — setup needed</h2>
            <p className="muted">Supabase connection details are missing.</p>
          </div>
        </div>
        <ol className="steps">
          <li>
            In the Supabase Dashboard open <strong>Project Settings → API</strong> and copy the <em>Project URL</em> and the{' '}
            <em>anon public</em> key.
          </li>
          <li>
            Create a file <code>admin/.env.local</code> (copy <code>.env.example</code>):
            <pre className="code">{`VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-public-key`}</pre>
          </li>
          <li>
            Restart the dev server (<code>npm run dev</code>). On Vercel / Netlify, add the same two variables in the site's
            environment settings and redeploy.
          </li>
          <li>
            Make sure you ran <code>supabase/schema.sql</code> in the SQL Editor of your project.
          </li>
        </ol>
        <p className="muted small">The anon key is safe to ship in the browser — all writes are protected by Row Level Security and the admins table.</p>
      </div>
    </div>
  );
}
