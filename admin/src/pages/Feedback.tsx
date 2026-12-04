import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, qs } from '../lib/api';
import { errorMessage } from '../lib/errors';
import { formatDateTime } from '../lib/util';
import { parseSuggestedBus } from '../lib/newBus';
import type { FeedbackKind, FeedbackRow, FeedbackStatus } from '../lib/types';
import { Badge, Empty, ErrorBox, Loading, PageHeader, Pagination } from '../components/States';
import { useConfirm } from '../components/Confirm';
import { useToast } from '../components/Toast';

const KIND_LABEL: Record<FeedbackKind, string> = {
  timing: 'Wrong timing',
  missing_bus: 'Missing bus',
  suggestion: 'Suggestion',
  other: 'Other',
};
const STATUS_TONE: Record<FeedbackStatus, 'red' | 'amber' | 'green'> = { new: 'red', seen: 'amber', resolved: 'green' };
const PAGE_SIZE = 20;

export function FeedbackPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const confirm = useConfirm();
  const [status, setStatus] = useState<FeedbackStatus | 'all'>('new');
  const [kind, setKind] = useState<FeedbackKind | 'all'>('all');
  const [page, setPage] = useState(0);
  // All reports for the selected status (server returns the newest 500); kind filter + pagination happen here.
  const [all, setAll] = useState<FeedbackRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setAll(await api.get<FeedbackRow[]>(`/api/admin/feedback${qs({ status: status === 'all' ? '' : status })}`));
    } catch (err) {
      setError(errorMessage(err));
      setAll([]);
    }
  }, [status]);

  const filtered = all === null ? null : all.filter((r) => kind === 'all' || r.kind === kind);
  const rows = filtered === null ? null : filtered.slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE);
  const total = filtered?.length ?? 0;

  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => setPage(0), [status, kind]);

  const setRowStatus = async (r: FeedbackRow, st: FeedbackStatus) => {
    try {
      await api.patch(`/api/admin/feedback/${r.id}`, { status: st });
    } catch (err) {
      return toast.error(errorMessage(err));
    }
    toast.success(`Marked as ${st}`);
    if (status !== 'all' && status !== st) setAll((xs) => xs?.filter((x) => x.id !== r.id) ?? null);
    else setAll((xs) => xs?.map((x) => (x.id === r.id ? { ...x, status: st } : x)) ?? null);
  };

  const remove = async (r: FeedbackRow) => {
    const ok = await confirm({ title: 'Delete feedback?', message: 'Permanently delete this report?' });
    if (!ok) return;
    try {
      await api.del(`/api/admin/feedback/${r.id}`);
    } catch (err) {
      return toast.error(errorMessage(err));
    }
    toast.success('Feedback deleted');
    setAll((xs) => xs?.filter((x) => x.id !== r.id) ?? null);
  };

  // Keep the page in range after rows are removed.
  useEffect(() => {
    if (page > 0 && page * PAGE_SIZE >= total) setPage(Math.max(0, Math.ceil(total / PAGE_SIZE) - 1));
  }, [page, total]);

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
                {(() => {
                  const bus = parseSuggestedBus(r.message);
                  if (!bus) return <p className="feedback-message">{r.message}</p>;
                  return (
                    <div className="suggested-bus">
                      <div className="row gap wrap">
                        <strong>🚌 {bus.busName || 'Unnamed bus'}</strong>
                        <Badge tone="teal">{bus.busType}</Badge>
                        <Badge tone="gray">{bus.by === 'owner' ? 'from bus owner / staff' : 'from a passenger'}</Badge>
                      </div>
                      <ol className="suggested-stops">
                        {bus.stops.map((s, i) => (
                          <li key={i}>
                            <span>{s.name}</span>
                            <span className="mono">{s.time || '—'}</span>
                          </li>
                        ))}
                      </ol>
                      {bus.note && <p className="muted small">Note: {bus.note}</p>}
                      <button className="btn btn-primary btn-sm" onClick={() => navigate('/add', { state: { suggested: bus, feedbackId: r.id } })}>
                        ＋ Check and add this bus
                      </button>
                    </div>
                  );
                })()}
                <div className="feedback-links small">
                  {r.trip_id && r.trip_route_name !== null && (
                    <span>
                      Trip:{' '}
                      <Link to={`/trips/${r.trip_id}`}>
                        {r.trip_bus_name || 'Unnamed bus'}
                        {` — ${r.trip_route_name}`}
                      </Link>
                    </span>
                  )}
                  {r.trip_id && r.trip_route_name === null && <span className="muted">Trip: (deleted)</span>}
                  {r.stop_name && (
                    <span>
                      Stop: <strong>{r.stop_name}</strong>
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
