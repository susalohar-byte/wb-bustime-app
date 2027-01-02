import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';

const NAV = [
  { to: '/add', label: 'Add a bus', bn: 'বাস যোগ করুন', icon: '＋', add: true },
  { to: '/', label: 'Home', bn: 'হোম', icon: '🏠', end: true },
  { to: '/trips', label: 'Buses', bn: 'সব বাস ও সময়', icon: '🚌' },
  { to: '/routes', label: 'Routes', bn: 'রুট', icon: '🛣️' },
  { to: '/stops', label: 'Stops', bn: 'স্টপ', icon: '📍' },
  { to: '/import', label: 'Excel / CSV import', bn: 'একসাথে অনেক বাস', icon: '📄' },
  { to: '/bus-details', label: 'Numbers & phones', bn: 'গাড়ির নম্বর ও ফোন', icon: '📞' },
  { to: '/feedback', label: 'Feedback', bn: 'ইউজারের মতামত', icon: '💬' },
  { to: '/settings', label: 'App settings', bn: 'অ্যাড ও অ্যাপ সেটিংস', icon: '⚙️' },
];
// phone: the five things used most, always one tap away
const BOTTOM = [
  { to: '/', label: 'Home', icon: '🏠', end: true },
  { to: '/trips', label: 'Buses', icon: '🚌' },
  { to: '/add', label: 'Add bus', icon: '＋', add: true },
  { to: '/routes', label: 'Routes', icon: '🛣️' },
  { to: '/stops', label: 'Stops', icon: '📍' },
];

export function Layout() {
  const { email, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const location = useLocation();

  useEffect(() => setOpen(false), [location.pathname]);

  return (
    <div className={`shell ${open ? 'nav-open' : ''}`}>
      <aside className="sidebar">
        <div className="brand">
          <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" width={32} height={32} />
          <div>
            <div className="brand-name">Bus Asche</div>
            <div className="brand-sub">Admin panel</div>
          </div>
        </div>
        <nav className="nav">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => `nav-link ${n.add ? 'nav-add' : ''} ${isActive ? 'active' : ''}`}>
              <span className="nav-icon" aria-hidden>
                {n.icon}
              </span>
              <span className="nav-label">
                {n.label}
                <small>{n.bn}</small>
              </span>
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-footer">
          <div className="user-email" title={email ?? ''}>
            {email}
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
          <span className="topbar-title">Bus Asche Admin</span>
        </header>
        <main className="content">
          <Outlet />
        </main>
        <nav className="bottom-nav" aria-label="Quick navigation">
          {BOTTOM.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => `${n.add ? 'bn-add' : ''} ${isActive ? 'active' : ''}`}>
              <span className="bn-ico" aria-hidden>
                {n.icon}
              </span>
              {n.label}
            </NavLink>
          ))}
        </nav>
      </div>
    </div>
  );
}
