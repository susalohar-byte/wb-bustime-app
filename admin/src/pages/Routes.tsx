import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { errorMessage } from '../lib/errors';
import type { Route } from '../lib/types';
import { Badge, Empty, ErrorBox, Loading, PageHeader } from '../components/States';

interface RouteRow extends Route {
  route_stops: { count: number }[];
  trips: { count: number }[];
}

export function RoutesPage() {
  const navigate = useNavigate();
  const [rows, setRows] = useState<RouteRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [show, setShow] = useState<'all' | 'active' | 'inactive' | 'featured'>('all');

  const load = useCallback(async () => {
    setError(null);
    const { data, error: err } = await supabase
      .from('routes')
      .select('*, route_stops(count), trips(count)')
      .order('is_featured', { ascending: false })
      .order('name');
    if (err) {
      setError(errorMessage(err));
      setRows([]);
    } else setRows((data ?? []) as RouteRow[]);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const term = q.trim().toLowerCase();
  const filtered = (rows ?? []).filter((r) => {
    if (show === 'active' && !r.is_active) return false;
    if (show === 'inactive' && r.is_active) return false;
    if (show === 'featured' && !r.is_featured) return false;
    if (!term) return true;
    return [r.name, r.name_bn, r.code, r.description].some((v) => v?.toLowerCase().includes(term));
  });

  return (
    <>
      <PageHeader
        title="Routes"
        subtitle="A route is an ordered list of stops. Trips (buses) run on routes."
        actions={
          <Link to="/routes/new" className="btn btn-primary">
            + New route
          </Link>
        }
      />
      <div className="card">
        <div className="toolbar">
          <input className="search" placeholder="Search routes…" value={q} onChange={(e) => setQ(e.target.value)} />
          <select value={show} onChange={(e) => setShow(e.target.value as typeof show)}>
            <option value="all">All routes</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="featured">Featured</option>
          </select>
        </div>
        {error && <ErrorBox message={error} onRetry={() => void load()} />}
        {rows === null ? (
          <Loading />
        ) : filtered.length === 0 && !error ? (
          <Empty title="No routes">{rows.length ? 'No routes match your filter.' : 'Create a route or use CSV import.'}</Empty>
        ) : (
          <div className="table-wrap">
            <table className="table hover">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Name</th>
                  <th>Stops</th>
                  <th>Trips</th>
                  <th>Status</th>
                  <th className="right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((r) => (
                  <tr key={r.id} onClick={() => navigate(`/routes/${r.id}`)} className="clickable">
                    <td className="mono">{r.code ?? <span className="muted">—</span>}</td>
                    <td>
                      <strong>{r.name}</strong>
                      {r.name_bn && <div className="muted small" lang="bn">{r.name_bn}</div>}
                    </td>
                    <td>{r.route_stops[0]?.count ?? 0}</td>
                    <td>{r.trips[0]?.count ?? 0}</td>
                    <td className="nowrap">
                      {r.is_active ? <Badge tone="green">Active</Badge> : <Badge>Inactive</Badge>}{' '}
                      {r.is_featured && <Badge tone="amber">★ Featured</Badge>}
                    </td>
                    <td className="right nowrap" onClick={(e) => e.stopPropagation()}>
                      <Link to={`/routes/${r.id}`} className="btn btn-sm">
                        Edit
                      </Link>{' '}
                      <Link to={`/trips?route=${r.id}`} className="btn btn-sm">
                        Trips
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
