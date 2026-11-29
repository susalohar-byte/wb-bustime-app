import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { errorMessage } from '../lib/errors';
import type { RouteRow } from '../lib/types';
import { Badge, Empty, ErrorBox, Loading, PageHeader } from '../components/States';

export function RoutesPage() {
  const navigate = useNavigate();
  const [rows, setRows] = useState<RouteRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [show, setShow] = useState<'all' | 'active' | 'inactive' | 'featured'>('all');

  const load = useCallback(async () => {
    setError(null);
    try {
      const data = await api.get<RouteRow[]>('/api/admin/routes');
      // Featured first, then by name (server sorts by name).
      setRows([...data].sort((a, b) => Number(b.is_featured) - Number(a.is_featured) || a.name.localeCompare(b.name)));
    } catch (err) {
      setError(errorMessage(err));
      setRows([]);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const term = q.trim().toLowerCase();
  // "Siliguri to Malda" / "Siliguri → Malda" / "শিলিগুড়ি থেকে মালদা": both stops on the route, in that order
  const pair = term.split(/\s+(?:to|থেকে)\s+|\s*(?:→|->)\s*/).map((x) => x.trim()).filter(Boolean);
  const filtered = (rows ?? []).filter((r) => {
    if (show === 'active' && !r.is_active) return false;
    if (show === 'inactive' && r.is_active) return false;
    if (show === 'featured' && !r.is_featured) return false;
    if (!term) return true;
    const stops = (r.stop_names ?? '').toLowerCase().split(' · ');
    if (pair.length === 2) {
      const a = stops.findIndex((s) => s.includes(pair[0]!));
      const b = stops.findIndex((s, i) => i > a && s.includes(pair[1]!));
      if (a >= 0 && b > a) return true;
    }
    return [r.name, r.name_bn, r.code, r.description, r.stop_names].some((v) => v?.toLowerCase().includes(term));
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
          <input
            className="search"
            placeholder="Search route, code or any stop — e.g. “Siliguri to Malda”"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            aria-label="Search routes"
          />
          {rows && term ? (
            <span className="muted small">
              {filtered.length} of {rows.length}
            </span>
          ) : null}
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
                      {r.stop_names && (
                        <div className="muted small" style={{ maxWidth: 520 }}>
                          {r.stop_names
                            .split(' · ')
                            .map((x) => x.replace(/\s+[\u0980-\u09FF].*$/, ''))
                            .join(' → ')}
                        </div>
                      )}
                    </td>
                    <td>{r.stop_count}</td>
                    <td>{r.trip_count}</td>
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
