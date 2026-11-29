import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';

const NAV = [
  { to: '/', label: 'Dashboard', icon: '◫', end: true },
  { to: '/stops', label: 'Stops', icon: '◉' },
  { to: '/routes', label: 'Routes', icon: '⇌' },
  { to: '/trips', label: 'Trips / Buses', icon: '🚌' },
  { to: '/import', label: 'CSV Import', icon: '⇪' },
  { to: '/feedback', label: 'Feedback', icon: '✉' },
  { to: '/settings', label: 'App Settings', icon: '⚙' },
];

export function Layout() {
  const { session, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const location = useLocation();

  useEffect(() => setOpen(false), [location.pathname]);

  return (
    <div className={`shell ${open ? 'nav-open' : ''}`}>
      <aside className="sidebar">
        <div className="brand">
          <img src="/favicon.svg" alt="" width={32} height={32} />
          <div>
            <div className="brand-name">WB BusTime</div>
            <div className="brand-sub">Admin panel</div>
          </div>
        </div>
        <nav className="nav">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
              <span className="nav-icon" aria-hidden>
                {n.icon}
              </span>
              {n.label}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-footer">
          <div className="user-email" title={session?.user.email ?? ''}>
            {session?.user.email}
          </div>
          <button className="btn btn-ghost-dark btn-sm" onClick={() => void signOut()}>
            Log out
          </button>
        </div>
      </aside>
      <div className="backdrop" onClick={() => setOpen(false)} />
      <div className="main">
        <header className="topbar">
          <button className="icon-btn menu-btn" onClick={() => setOpen((o) => !o)} aria-label="Toggle menu">
            ☰
          </button>
          <span className="topbar-title">WB BusTime Admin</span>
        </header>
        <main className="content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
