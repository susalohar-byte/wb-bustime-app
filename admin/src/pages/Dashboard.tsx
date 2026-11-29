import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { errorMessage } from '../lib/errors';
import { formatDateTime } from '../lib/util';
import type { AppConfig, RouteRow, Stats as ApiStats, TripRow } from '../lib/types';
import { ErrorBox, Loading, PageHeader } from '../components/States';

interface Stats {
  stops: number;
  routes: number;
  activeRoutes: number | null;
  trips: number;
  activeTrips: number | null;
  newFeedback: number;
  dataVersion: number | null;
  configUpdated: string | null;
  adsEnabled: boolean;
  maintenance: boolean;
}

export function Dashboard() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [st, cfg] = await Promise.all([api.get<ApiStats>('/api/admin/stats'), api.get<AppConfig | null>('/api/admin/config')]);
      setStats({
        stops: st.stops,
        routes: st.routes,
        activeRoutes: null,
        trips: st.trips,
        activeTrips: null,
        newFeedback: st.new_feedback,
        dataVersion: st.data_version ?? cfg?.data_version ?? null,
        configUpdated: cfg?.updated_at ?? null,
        adsEnabled: cfg?.ads_enabled ?? false,
        maintenance: cfg?.maintenance_mode ?? false,
      });
    } catch (e) {
      setError(errorMessage(e));
      return;
    }
    // Secondary: "N active" counts (non-blocking; the cards show … until they arrive).
    void Promise.all([api.get<RouteRow[]>('/api/admin/routes'), api.get<TripRow[]>('/api/admin/trips')])
      .then(([routes, trips]) =>
        setStats((s) =>
          s
            ? { ...s, activeRoutes: routes.filter((r) => r.is_active).length, activeTrips: trips.filter((t) => t.is_active).length }
            : s,
        ),
      )
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <>
      <PageHeader title="Dashboard" subtitle="Overview of the WB BusTime timetable database" />
      {error && <ErrorBox message={error} onRetry={() => void load()} />}
      {!stats && !error && <Loading />}
      {stats && (
        <>
          {stats.maintenance && (
            <div className="alert alert-warn">
              Maintenance mode is <strong>ON</strong> — the mobile app is showing the maintenance message.{' '}
              <Link to="/settings">Change</Link>
            </div>
          )}
          <div className="stat-grid">
            <Link to="/stops" className="stat-card">
              <div className="stat-label">Stops</div>
              <div className="stat-value">{stats.stops}</div>
              <div className="stat-foot">Bus stops & towns</div>
            </Link>
            <Link to="/routes" className="stat-card">
              <div className="stat-label">Routes</div>
              <div className="stat-value">{stats.routes}</div>
              <div className="stat-foot">{stats.activeRoutes ?? '…'} active</div>
            </Link>
            <Link to="/trips" className="stat-card">
              <div className="stat-label">Trips (bus services)</div>
              <div className="stat-value">{stats.trips}</div>
              <div className="stat-foot">{stats.activeTrips ?? '…'} active</div>
            </Link>
            <Link to="/feedback" className={`stat-card ${stats.newFeedback > 0 ? 'stat-alert' : ''}`}>
              <div className="stat-label">New feedback</div>
              <div className="stat-value">{stats.newFeedback}</div>
              <div className="stat-foot">Unread user reports</div>
            </Link>
            <Link to="/settings" className="stat-card">
              <div className="stat-label">Data version</div>
              <div className="stat-value">{stats.dataVersion ?? '—'}</div>
              <div className="stat-foot">Apps refresh their cache when this changes</div>
            </Link>
            <Link to="/settings" className="stat-card">
              <div className="stat-label">Ads</div>
              <div className="stat-value small-value">{stats.adsEnabled ? 'Enabled' : 'Disabled'}</div>
              <div className="stat-foot">Config updated {formatDateTime(stats.configUpdated)}</div>
            </Link>
          </div>

          <h2 className="section-title">Quick actions</h2>
          <div className="quick-grid">
            <Link to="/routes/new" className="quick-card">
              <strong>+ New route</strong>
              <span>Define the ordered stops and typical travel minutes.</span>
            </Link>
            <Link to="/trips" className="quick-card">
              <strong>+ Add a bus</strong>
              <span>Create a trip on a route and auto-generate its timings.</span>
            </Link>
            <Link to="/import" className="quick-card">
              <strong>⇪ Bulk CSV import</strong>
              <span>Load many buses and stops at once from a spreadsheet.</span>
            </Link>
            <Link to="/feedback" className="quick-card">
              <strong>✉ Review feedback</strong>
              <span>Fix wrong timings reported by users.</span>
            </Link>
            <Link to="/settings" className="quick-card">
              <strong>⚙ App settings</strong>
              <span>AdMob, announcements, forced updates & maintenance.</span>
            </Link>
          </div>
        </>
      )}
    </>
  );
}
