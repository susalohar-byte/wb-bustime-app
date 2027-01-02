import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { errorMessage } from '../lib/errors';
import { formatDateTime } from '../lib/util';
import type { AppConfig, RouteRow, Stats as ApiStats, TripRow } from '../lib/types';
import { ErrorBox, Loading } from '../components/States';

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
      <div className="hero">
        <div>
          <h1>Bus Asche Admin</h1>
          <p>এখান থেকে বাস, রুট, স্টপ আর অ্যাপের সব সেটিংস বদলানো যায়। সেভ করলেই অ্যাপে চলে আসে।</p>
        </div>
        <Link to="/add" className="btn btn-lime btn-lg">
          ＋ Add a bus
        </Link>
      </div>
      <div className="action-grid">
        <Link to="/add" className="action-tile">
          <div className="action-icon lime">🚌</div>
          <div>
            <strong>Add a bus</strong>
            <span>বাসের নাম, রুট আর সময় — ৩ ধাপে</span>
          </div>
        </Link>
        <Link to="/trips" className="action-tile">
          <div className="action-icon">✏️</div>
          <div>
            <strong>Edit a bus</strong>
            <span>সময় বা নাম বদলান, বাস বন্ধ করুন</span>
          </div>
        </Link>
        <Link to="/routes" className="action-tile">
          <div className="action-icon">🛣️</div>
          <div>
            <strong>Routes</strong>
            <span>রুট আর তার স্টপ যোগ / বদল</span>
          </div>
        </Link>
        <Link to="/stops" className="action-tile">
          <div className="action-icon pink">📍</div>
          <div>
            <strong>Stops</strong>
            <span>স্টপের নাম, বাংলা নাম, জেলা</span>
          </div>
        </Link>
        <Link to="/import" className="action-tile">
          <div className="action-icon">📄</div>
          <div>
            <strong>Excel / CSV import</strong>
            <span>একসাথে অনেক বাস তুলুন</span>
          </div>
        </Link>
        <Link to="/bus-details" className="action-tile">
          <div className="action-icon lime">📞</div>
          <div>
            <strong>Numbers &amp; phones</strong>
            <span>গাড়ির নম্বর আর ফোন একসাথে বসান</span>
          </div>
        </Link>
        <Link to="/settings" className="action-tile">
          <div className="action-icon pink">⚙️</div>
          <div>
            <strong>Ads &amp; app settings</strong>
            <span>AdMob ID, ঘোষণা, আপডেট</span>
          </div>
        </Link>
      </div>
      <h2 className="section-title">Overview</h2>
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

        </>
      )}
    </>
  );
}
