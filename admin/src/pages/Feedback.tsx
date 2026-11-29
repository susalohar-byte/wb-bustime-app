import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { errorMessage } from '../lib/errors';
import { formatDateTime } from '../lib/util';
import type { Feedback, FeedbackKind, FeedbackStatus } from '../lib/types';
import { Badge, Empty, ErrorBox, Loading, PageHeader, Pagination } from '../components/States';
import { useConfirm } from '../components/Confirm';
import { useToast } from '../components/Toast';

interface FeedbackRow extends Feedback {
  trip: { id: string; bus_name: string | null; route_id: string; route: { name: string } | null } | null;
  stop: { id: string; name: string; district: string | null } | null;
}

const KIND_LABEL: Record<FeedbackKind, string> = {
  timing: 'Wrong timing',
  missing_bus: 'Missing bus',
  suggestion: 'Suggestion',
  other: 'Other',
};
const STATUS_TONE: Record<FeedbackStatus, 'red' | 'amber' | 'green'> = { new: 'red', seen: 'amber', resolved: 'green' };
const PAGE_SIZE = 20;

export function FeedbackPage() {
  const toast = useToast();
  const confirm = useConfirm();
  const [status, setStatus] = useState<FeedbackStatus | 'all'>('new');
  const [kind, setKind] = useState<FeedbackKind | 'all'>('all');
  const [page, setPage] = useState(0);
  const [rows, setRows] = useState<FeedbackRow[] | null>(null);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    let q = supabase
      .from('feedback')
      .select('*, trip:trips(id, bus_name, route_id, route:routes(name)), stop:stops(id, name, district)', { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1);
    if (status !== 'all') q = q.eq('status', status);
    if (kind !== 'all') q = q.eq('kind', kind);
    const { data, count, error: err } = await q;
    if (err) {
      setError(errorMessage(err));
      setRows([]);
      return;
    }
    setRows((data ?? []) as unknown as FeedbackRow[]);
    setTotal(count ?? 0);
  }, [status, kind, page]);

  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => setPage(0), [status, kind]);

  const setRowStatus = async (r: FeedbackRow, s: FeedbackStatus) => {
    const { error: err } = await supabase.from('feedback').update({ status: s }).eq('id', r.id);
    if (err) return toast.error(errorMessage(err));
    toast.success(`Marked as ${s}`);
    if (status !== 'all' && status !== s) {
      setRows((xs) => xs?.filter((x) => x.id !== r.id) ?? null);
      setTotal((t) => Math.max(0, t - 1));
    } else setRows((xs) => xs?.map((x) => (x.id === r.id ? { ...x, status: s } : x)) ?? null);
  };

  const remove = async (r: FeedbackRow) => {
    const ok = await confirm({ title: 'Delete feedback?', message: 'Permanently delete this report?' });
    if (!ok) return;
    const { error: err } = await supabase.from('feedback').delete().eq('id', r.id);
    if (err) return toast.error(errorMessage(err));
    toast.success('Feedback deleted');
    setRows((xs) => xs?.filter((x) => x.id !== r.id) ?? null);
    setTotal((t) => Math.max(0, t - 1));
  };

  return (
    <>
      <PageHeader title="Feedback" subtitle="Reports sent by app users — wrong timings, missing buses and suggestions." />
      <div className="card">
        <div className="toolbar">
          <div className="seg">
            {(['new', 'seen', 'resolved', 'all'] as const).map((s) => (
              <button key={s} className={`seg-btn ${status === s ? 'active' : ''}`} onClick={() => setStatus(s)}>
                {s === 'all' ? 'All' : s[0]!.toUpperCase() + s.slice(1)}
              </button>
            ))}
          </div>
          <select value={kind} onChange={(e) => setKind(e.target.value as FeedbackKind | 'all')}>
            <option value="all">All kinds</option>
            {(Object.keys(KIND_LABEL) as FeedbackKind[]).map((k) => (
              <option key={k} value={k}>
                {KIND_LABEL[k]}
              </option>
            ))}
          </select>
          <button className="btn btn-sm" onClick={() => void load()}>
            ↻ Refresh
          </button>
        </div>
        {error && <ErrorBox message={error} onRetry={() => void load()} />}
        {rows === null ? (
          <Loading />
        ) : rows.length === 0 && !error ? (
          <Empty title="No feedback here">{status === 'new' ? 'You are all caught up.' : 'Nothing matches this filter.'}</Empty>
        ) : (
          <div className="feedback-list">
            {rows.map((r) => (
              <div key={r.id} className={`feedback-item status-${r.status}`}>
                <div className="feedback-meta">
                  <Badge tone={STATUS_TONE[r.status]}>{r.status}</Badge>
                  <Badge tone="blue">{KIND_LABEL[r.kind] ?? r.kind}</Badge>
                  <span className="muted small">{formatDateTime(r.created_at)}</span>
                </div>
                <p className="feedback-message">{r.message}</p>
                <div className="feedback-links small">
                  {r.trip && (
                    <span>
                      Trip:{' '}
                      <Link to={`/trips/${r.trip.id}`}>
                        {r.trip.bus_name || 'Unnamed bus'}
                        {r.trip.route ? ` — ${r.trip.route.name}` : ''}
                      </Link>
                    </span>
                  )}
                  {!r.trip && r.trip_id && <span className="muted">Trip: (deleted)</span>}
                  {r.stop && (
                    <span>
                      Stop: <strong>{r.stop.name}</strong>
                      {r.stop.district ? ` (${r.stop.district})` : ''}
                    </span>
                  )}
                  {r.contact && (
                    <span>
                      Contact: <span className="mono">{r.contact}</span>
                    </span>
                  )}
                </div>
                <div className="feedback-actions">
                  {r.status !== 'seen' && (
                    <button className="btn btn-sm" onClick={() => void setRowStatus(r, 'seen')}>
                      Mark seen
                    </button>
                  )}
                  {r.status !== 'resolved' && (
                    <button className="btn btn-sm btn-success" onClick={() => void setRowStatus(r, 'resolved')}>
                      ✓ Resolve
                    </button>
                  )}
                  {r.status !== 'new' && (
                    <button className="btn btn-sm" onClick={() => void setRowStatus(r, 'new')}>
                      Mark new
                    </button>
                  )}
                  <span className="spacer" />
                  <button className="btn btn-sm btn-danger-ghost" onClick={() => void remove(r)}>
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
        <Pagination page={page} pageSize={PAGE_SIZE} total={total} onPage={setPage} />
      </div>
    </>
  );
}
