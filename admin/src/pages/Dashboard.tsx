import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { errorMessage } from '../lib/errors';
import { formatDateTime } from '../lib/util';
import { ErrorBox, Loading, PageHeader } from '../components/States';

interface Stats {
  stops: number;
  routes: number;
  activeRoutes: number;
  trips: number;
  activeTrips: number;
  newFeedback: number;
  dataVersion: number | null;
  configUpdated: string | null;
  adsEnabled: boolean;
  maintenance: boolean;
}

async function count(table: string, filter?: [string, unknown]): Promise<number> {
  let q = supabase.from(table).select('*', { count: 'exact', head: true });
  if (filter) q = q.eq(filter[0], filter[1]);
  const { count: c, error } = await q;
  if (error) throw error;
  return c ?? 0;
}

export function Dashboard() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [stops, routes, activeRoutes, trips, activeTrips, newFeedback, cfg] = await Promise.all([
        count('stops'),
        count('routes'),
        count('routes', ['is_active', true]),
        count('trips'),
        count('trips', ['is_active', true]),
        count('feedback', ['status', 'new']),
        supabase.from('app_config').select('data_version, updated_at, ads_enabled, maintenance_mode').eq('id', 1).maybeSingle(),
      ]);
      if (cfg.error) throw cfg.error;
      const c = cfg.data as { data_version: number; updated_at: string; ads_enabled: boolean; maintenance_mode: boolean } | null;
      setStats({
        stops,
        routes,
        activeRoutes,
        trips,
        activeTrips,
        newFeedback,
        dataVersion: c?.data_version ?? null,
        configUpdated: c?.updated_at ?? null,
        adsEnabled: c?.ads_enabled ?? false,
        maintenance: c?.maintenance_mode ?? false,
      });
    } catch (e) {
      setError(errorMessage(e));
    }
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
              <div className="stat-foot">{stats.activeRoutes} active</div>
            </Link>
            <Link to="/trips" className="stat-card">
              <div className="stat-label">Trips (bus services)</div>
              <div className="stat-value">{stats.trips}</div>
              <div className="stat-foot">{stats.activeTrips} active</div>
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
