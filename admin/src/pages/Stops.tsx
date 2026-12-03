import { useCallback, useEffect, useState } from 'react';
import { api, qs } from '../lib/api';
import { errorMessage, isConflict } from '../lib/errors';
import { WB_DISTRICTS } from '../lib/districts';
import { useDebounced } from '../lib/util';
import type { Stop } from '../lib/types';
import { Badge, Empty, ErrorBox, Loading, PageHeader, Pagination } from '../components/States';
import { StopFormModal } from '../components/StopForm';
import { useConfirm } from '../components/Confirm';
import { useToast } from '../components/Toast';

const PAGE_SIZE = 25;

export function StopsPage() {
  const toast = useToast();
  const confirm = useConfirm();
  const [q, setQ] = useState('');
  const [district, setDistrict] = useState('');
  const [popularOnly, setPopularOnly] = useState(false);
  const [page, setPage] = useState(0);
  const [rows, setRows] = useState<Stop[] | null>(null);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Stop | null | 'new'>(null);
  const debounced = useDebounced(q, 300);

  const load = useCallback(async () => {
    setError(null);
    const term = debounced.trim();
    try {
      if (!district && !popularOnly) {
        // Plain search: let the server paginate.
        const res = await api.get<{ rows: Stop[]; total: number }>(
          `/api/admin/stops${qs({ q: term, page: page + 1, limit: PAGE_SIZE })}`,
        );
        setRows(res.rows);
        setTotal(res.total);
        return;
      }
      // District / popular filters: fetch the matching set and filter + paginate here.
      const res = await api.get<{ rows: Stop[]; total: number }>(`/api/admin/stops${qs({ q: term, page: 1, limit: 5000 })}`);
      const d = district.toLowerCase();
      const all = res.rows.filter((s) => {
        if (district === '__none' && s.district !== null) return false;
        if (district && district !== '__none' && (s.district ?? '').toLowerCase() !== d) return false;
        if (popularOnly && !s.is_popular) return false;
        return true;
      });
      setRows(all.slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE));
      setTotal(all.length);
    } catch (err) {
      setError(errorMessage(err));
      setRows([]);
    }
  }, [debounced, district, popularOnly, page]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => setPage(0), [debounced, district, popularOnly]);

  const remove = async (s: Stop) => {
    const ok = await confirm({
      title: 'Delete stop?',
      message: (
        <>
          Delete <strong>{s.name}</strong>
          {s.district ? ` (${s.district})` : ''}? This cannot be undone.
        </>
      ),
    });
    if (!ok) return;
    try {
      await api.del(`/api/admin/stops/${s.id}`);
    } catch (err) {
      toast.error(
        isConflict(err)
          ? `"${s.name}" is used by one or more routes or trips. Remove it from those first, then delete.`
          : errorMessage(err),
      );
      return;
    }
    toast.success('Stop deleted');
    void load();
  };

  const togglePopular = async (s: Stop) => {
    try {
      await api.patch(`/api/admin/stops/${s.id}`, { is_popular: !s.is_popular });
    } catch (err) {
      toast.error(errorMessage(err));
      return;
    }
    setRows((rs) => rs?.map((r) => (r.id === s.id ? { ...r, is_popular: !s.is_popular } : r)) ?? null);
  };

  return (
    <>
      <PageHeader
        title="Stops"
        subtitle="Bus stops, towns and junctions used by routes and trips"
        actions={
          <button className="btn btn-primary" onClick={() => setEditing('new')}>
            + New stop
          </button>
        }
      />
      <div className="card">
        <div className="toolbar">
          <input className="search" placeholder="Search English or Bengali name…" value={q} onChange={(e) => setQ(e.target.value)} />
          <select value={district} onChange={(e) => setDistrict(e.target.value)}>
            <option value="">All districts</option>
            {WB_DISTRICTS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
            <option value="__none">(No district)</option>
          </select>
          <label className="check">
            <input type="checkbox" checked={popularOnly} onChange={(e) => setPopularOnly(e.target.checked)} />
            <span>Popular only</span>
          </label>
        </div>
        {error && <ErrorBox message={error} onRetry={() => void load()} />}
        {rows === null ? (
          <Loading />
        ) : rows.length === 0 && !error ? (
          <Empty title="No stops found">{q || district ? 'Try a different search.' : 'Create your first stop to get started.'}</Empty>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Bengali</th>
                  <th>District</th>
                  <th>Location</th>
                  <th>Popular</th>
                  <th className="right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((s) => (
                  <tr key={s.id}>
                    <td>
                      <strong>{s.name}</strong>
                    </td>
                    <td lang="bn">{s.name_bn ?? <span className="muted">—</span>}</td>
                    <td>
                      {s.district ?? <span className="muted">—</span>}
                      {s.pincode ? <span className="muted small"> • {s.pincode}</span> : null}
                    </td>
                    <td className="mono small">
                      {s.lat !== null && s.lng !== null ? (
                        <a href={`https://www.google.com/maps?q=${s.lat},${s.lng}`} target="_blank" rel="noreferrer">
                          {s.lat.toFixed(4)}, {s.lng.toFixed(4)}
                        </a>
                      ) : (
                        <span className="muted">—</span>
                      )}
                    </td>
                    <td>
                      <button className="link-btn" onClick={() => void togglePopular(s)} title="Toggle popular">
                        {s.is_popular ? <Badge tone="amber">★ Popular</Badge> : <span className="muted">☆</span>}
                      </button>
                    </td>
                    <td className="right nowrap">
                      <button className="btn btn-sm" onClick={() => setEditing(s)}>
                        Edit
                      </button>{' '}
                      <button className="btn btn-sm btn-danger-ghost" onClick={() => void remove(s)}>
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination page={page} pageSize={PAGE_SIZE} total={total} onPage={setPage} />
      </div>
      {editing && (
        <StopFormModal
          stop={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            void load();
          }}
        />
      )}
    </>
  );
}
