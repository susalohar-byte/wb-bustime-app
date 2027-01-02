import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api, qs } from '../lib/api';
import { errorMessage } from '../lib/errors';
import { formatDuration, formatTime12 } from '../lib/time';
import { daysLabel, useDebounced } from '../lib/util';
import { BUS_TYPE_LABELS, type RouteRow, type TripRow as ApiTripRow } from '../lib/types';
import { Badge, Empty, ErrorBox, Loading, PageHeader } from '../components/States';
import { DuplicateTripModal } from '../components/DuplicateTripModal';
import { useConfirm } from '../components/Confirm';
import { useToast } from '../components/Toast';

interface TripRow extends ApiTripRow {
  first: number | null;
  last: number | null;
  origin: string | null;
  destination: string | null;
  stopCount: number;
}

export function TripsPage() {
  const [params, setParams] = useSearchParams();
  const routeId = params.get('route') ?? '';
  const navigate = useNavigate();
  const toast = useToast();
  const confirm = useConfirm();

  const [routes, setRoutes] = useState<RouteRow[] | null>(null);
  const [routesError, setRoutesError] = useState<string | null>(null);
  const [trips, setTrips] = useState<TripRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dirFilter, setDirFilter] = useState<'all' | 'up' | 'down'>('all');
  const [dup, setDup] = useState<TripRow | null>(null);
  // find a bus anywhere, without choosing its route first
  const [q, setQ] = useState(params.get('q') ?? '');
  const term = useDebounced(q.trim(), 350);
  const searching = term.length >= 2;

  useEffect(() => {
    api
      .get<RouteRow[]>('/api/admin/routes')
      .then((data) => setRoutes(data))
      .catch((err: unknown) => setRoutesError(errorMessage(err)));
  }, []);

  const load = useCallback(async () => {
    if (!routeId && !searching) {
      setTrips(null);
      return;
    }
    setTrips(null);
    setError(null);
    let list: ApiTripRow[];
    try {
      list = await api.get<ApiTripRow[]>(`/api/admin/trips${qs(searching ? { q: term } : { route_id: routeId })}`);
    } catch (err) {
      setError(errorMessage(err));
      setTrips([]);
      return;
    }
    const rows: TripRow[] = list.map((trip) => ({
      ...trip,
      first: trip.first_min,
      last: trip.last_min,
      origin: trip.origin_name,
      destination: trip.destination_name,
      stopCount: trip.stop_count,
    }));
    const sortKey = (r: TripRow) => (r.first === null ? Number.POSITIVE_INFINITY : r.first % 1440);
    // one route: by departure time; a search: keep the server's order (by bus name)
    if (!searching) rows.sort((a, b) => sortKey(a) - sortKey(b));
    setTrips(rows);
  }, [routeId, searching, term]);

  useEffect(() => {
    void load();
  }, [load]);

  const route = useMemo(() => routes?.find((r) => r.id === routeId) ?? null, [routes, routeId]);
  const visible = (trips ?? []).filter((t) => dirFilter === 'all' || t.direction === dirFilter);

  const remove = async (t: TripRow) => {
    const ok = await confirm({
      title: 'Delete trip?',
      message: (
        <>
          Delete <strong>{t.bus_name || 'this bus'}</strong> ({formatTime12(t.first)}, {t.direction === 'up' ? 'Up' : 'Down'}) and all of its
          stop timings?
        </>
      ),
    });
    if (!ok) return;
    try {
      await api.del(`/api/admin/trips/${t.id}`);
    } catch (err) {
      return toast.error(errorMessage(err));
    }
    toast.success('Trip deleted');
    setTrips((xs) => xs?.filter((x) => x.id !== t.id) ?? null);
  };

  const toggleActive = async (t: TripRow) => {
    try {
      await api.patch(`/api/admin/trips/${t.id}`, { is_active: !t.is_active });
    } catch (err) {
      return toast.error(errorMessage(err));
    }
    setTrips((xs) => xs?.map((x) => (x.id === t.id ? { ...x, is_active: !t.is_active } : x)) ?? null);
  };

  return (
    <>
      <PageHeader
        title="Buses"
        subtitle="সব বাস আর তাদের সময়। বাসের নামে ক্লিক করলে এডিট করা যায়।"
        actions={
          <Link to={routeId ? `/add?route=${routeId}` : '/add'} className="btn btn-primary">
            ＋ Add a bus
          </Link>
        }
      />
      <div className="card">
        <div className="toolbar">
          <input
            className="search"
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search bus: name, number, phone or stop…"
            aria-label="Search buses"
          />
        </div>
        <div className="toolbar">
          {routesError ? (
            <ErrorBox message={routesError} />
          ) : (
            <select
              className="grow"
              value={routeId}
              onChange={(e) => setParams(e.target.value ? { route: e.target.value } : {})}
              disabled={!routes}
            >
              <option value="">{routes ? '— Select a route —' : 'Loading routes…'}</option>
              {routes?.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                  {r.code ? ` (${r.code})` : ''}
                  {r.is_active ? '' : ' — inactive'}
                </option>
              ))}
            </select>
          )}
          {(routeId || searching) && (
            <select value={dirFilter} onChange={(e) => setDirFilter(e.target.value as typeof dirFilter)}>
              <option value="all">Both directions</option>
              <option value="up">Up only</option>
              <option value="down">Down only</option>
            </select>
          )}
          {route && (
            <Link to={`/routes/${route.id}`} className="btn btn-sm">
              Edit route stops
            </Link>
          )}
        </div>

        {searching && trips && !error ? (
          <p className="muted small" style={{ margin: '0 0 10px' }}>
            {trips.length === 0 ? 'No bus found' : `${trips.length}${trips.length >= 300 ? '+' : ''} bus${trips.length === 1 ? '' : 'es'} found`} for “{term}”
            {routeId ? ' — in all routes' : ''}
          </p>
        ) : null}
        {!routeId && !searching ? (
          <Empty title="Find a bus">বাসের নাম, গাড়ির নম্বর, ফোন বা স্টপের নাম লিখে খুঁজুন, অথবা উপরে একটা রুট বেছে নিন।</Empty>
        ) : error ? (
          <ErrorBox message={error} onRetry={() => void load()} />
        ) : trips === null ? (
          <Loading />
        ) : visible.length === 0 && searching ? (
          <Empty title="No bus found">অন্য বানানে বা নামের একটা অংশ লিখে দেখুন।</Empty>
        ) : visible.length === 0 ? (
          <Empty title="No trips on this route yet">
            <Link to={`/trips/new?route=${routeId}`} className="btn btn-primary btn-sm">
              + Add the first trip
            </Link>
          </Empty>
        ) : (
          <div className="table-wrap">
            <table className="table hover">
              <thead>
                <tr>
                  <th>Departs</th>
                  <th>Bus</th>
                  <th>Direction</th>
                  <th>Type</th>
                  <th>Days</th>
                  <th>Stops</th>
                  <th>Active</th>
                  <th className="right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((t) => (
                  <tr key={t.id} className="clickable" onClick={() => navigate(`/trips/${t.id}`)}>
                    <td className="nowrap">
                      <strong className="time">{formatTime12(t.first)}</strong>
                      {t.first !== null && t.last !== null && (
                        <div className="muted small">
                          arr {formatTime12(t.last)} · {formatDuration(t.last - t.first)}
                        </div>
                      )}
                    </td>
                    <td>
                      <strong>{t.bus_name || <span className="muted">Unnamed bus</span>}</strong>
                      {(t.bus_number || t.operator || t.contact_phone) && (
                        <div className="muted small">{[t.bus_number, t.operator, t.contact_phone].filter(Boolean).join(' · ')}</div>
                      )}
                      {searching && <div className="muted small">{t.route_name}</div>}
                    </td>
                    <td>
                      <Badge tone={t.direction === 'up' ? 'blue' : 'teal'}>{t.direction === 'up' ? '↑ Up' : '↓ Down'}</Badge>
                      {t.origin && (
                        <div className="muted small">
                          {t.origin} → {t.destination}
                        </div>
                      )}
                    </td>
                    <td>{BUS_TYPE_LABELS[t.bus_type] ?? t.bus_type}</td>
                    <td className="small">{daysLabel(t.days)}</td>
                    <td>{t.stopCount === 0 ? <Badge tone="red">No times</Badge> : t.stopCount}</td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <label className="switch" title="Toggle active">
                        <input type="checkbox" checked={t.is_active} onChange={() => void toggleActive(t)} />
                        <span />
                      </label>
                    </td>
                    <td className="right nowrap" onClick={(e) => e.stopPropagation()}>
                      <Link to={`/trips/${t.id}`} className="btn btn-sm">
                        Edit
                      </Link>{' '}
                      <button className="btn btn-sm" onClick={() => setDup(t)} title="Duplicate with new start time">
                        Duplicate
                      </button>{' '}
                      <button className="btn btn-sm btn-danger-ghost" onClick={() => void remove(t)}>
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {dup && (
        <DuplicateTripModal
          tripId={dup.id}
          label={`${dup.bus_name || 'trip'} (${formatTime12(dup.first)})`}
          currentStart={dup.first}
          onClose={() => setDup(null)}
          onDone={() => {
            setDup(null);
            void load();
          }}
        />
      )}
    </>
  );
}
