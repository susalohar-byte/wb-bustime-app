import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { errorMessage } from '../lib/errors';
import { formatDuration, formatTime12 } from '../lib/time';
import { daysLabel } from '../lib/util';
import { BUS_TYPE_LABELS, type Route, type Trip } from '../lib/types';
import { Badge, Empty, ErrorBox, Loading, PageHeader } from '../components/States';
import { DuplicateTripModal } from '../components/DuplicateTripModal';
import { useConfirm } from '../components/Confirm';
import { useToast } from '../components/Toast';

interface TripRow extends Trip {
  first: number | null;
  last: number | null;
  origin: string | null;
  destination: string | null;
  stopCount: number;
}

interface TsRow {
  trip_id: string;
  seq: number;
  arr_min: number | null;
  dep_min: number | null;
  stop: { name: string } | null;
}

export function TripsPage() {
  const [params, setParams] = useSearchParams();
  const routeId = params.get('route') ?? '';
  const navigate = useNavigate();
  const toast = useToast();
  const confirm = useConfirm();

  const [routes, setRoutes] = useState<Route[] | null>(null);
  const [routesError, setRoutesError] = useState<string | null>(null);
  const [trips, setTrips] = useState<TripRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dirFilter, setDirFilter] = useState<'all' | 'up' | 'down'>('all');
  const [dup, setDup] = useState<TripRow | null>(null);

  useEffect(() => {
    supabase
      .from('routes')
      .select('*')
      .order('name')
      .then(({ data, error: err }) => {
        if (err) setRoutesError(errorMessage(err));
        else setRoutes((data ?? []) as Route[]);
      });
  }, []);

  const load = useCallback(async () => {
    if (!routeId) {
      setTrips(null);
      return;
    }
    setTrips(null);
    setError(null);
    const t = await supabase.from('trips').select('*').eq('route_id', routeId);
    if (t.error) {
      setError(errorMessage(t.error));
      setTrips([]);
      return;
    }
    const list = (t.data ?? []) as Trip[];
    const ids = list.map((x) => x.id);
    const byTrip = new Map<string, TsRow[]>();
    // Fetch timings in chunks of trip ids (short URLs) and pages of 1000 rows (Supabase's default max-rows).
    for (let i = 0; i < ids.length; i += 50) {
      const chunk = ids.slice(i, i + 50);
      for (let from = 0; ; from += 1000) {
        const ts = await supabase
          .from('trip_stops')
          .select('trip_id, seq, arr_min, dep_min, stop:stops(name)')
          .in('trip_id', chunk)
          .order('trip_id')
          .order('seq')
          .range(from, from + 999);
        if (ts.error) {
          setError(errorMessage(ts.error));
          setTrips([]);
          return;
        }
        const page = (ts.data ?? []) as unknown as TsRow[];
        for (const row of page) {
          const arr = byTrip.get(row.trip_id) ?? [];
          arr.push(row);
          byTrip.set(row.trip_id, arr);
        }
        if (page.length < 1000) break;
      }
    }
    const rows: TripRow[] = list.map((trip) => {
      const st = (byTrip.get(trip.id) ?? []).sort((a, b) => a.seq - b.seq);
      const f = st[0];
      const l = st[st.length - 1];
      return {
        ...trip,
        first: f ? f.dep_min ?? f.arr_min : null,
        last: l ? l.arr_min ?? l.dep_min : null,
        origin: f?.stop?.name ?? null,
        destination: l?.stop?.name ?? null,
        stopCount: st.length,
      };
    });
    const sortKey = (r: TripRow) => (r.first === null ? Number.POSITIVE_INFINITY : r.first % 1440);
    rows.sort((a, b) => sortKey(a) - sortKey(b));
    setTrips(rows);
  }, [routeId]);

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
    const { error: err } = await supabase.from('trips').delete().eq('id', t.id);
    if (err) return toast.error(errorMessage(err));
    toast.success('Trip deleted');
    setTrips((xs) => xs?.filter((x) => x.id !== t.id) ?? null);
  };

  const toggleActive = async (t: TripRow) => {
    const { error: err } = await supabase.from('trips').update({ is_active: !t.is_active }).eq('id', t.id);
    if (err) return toast.error(errorMessage(err));
    setTrips((xs) => xs?.map((x) => (x.id === t.id ? { ...x, is_active: !t.is_active } : x)) ?? null);
  };

  return (
    <>
      <PageHeader
        title="Trips / Buses"
        subtitle="Each trip is one bus service on a route, with its own stop-by-stop timings."
        actions={
          routeId && (
            <Link to={`/trips/new?route=${routeId}`} className="btn btn-primary">
              + New trip
            </Link>
          )
        }
      />
      <div className="card">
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
          {routeId && (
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

        {!routeId ? (
          <Empty title="Choose a route">Select a route above to see and manage its buses.</Empty>
        ) : error ? (
          <ErrorBox message={error} onRetry={() => void load()} />
        ) : trips === null ? (
          <Loading />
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
                      {(t.bus_number || t.operator) && (
                        <div className="muted small">{[t.bus_number, t.operator].filter(Boolean).join(' · ')}</div>
                      )}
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
