import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, qs } from '../lib/api';
import { errorMessage } from '../lib/errors';
import { formatDateTime } from '../lib/util';
import { parseSuggestedBus, type SuggestedBus } from '../lib/newBus';
import { parseHHMM, rollOver } from '../lib/time';
import type { ImportResult, ImportRow, Stop } from '../lib/types';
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
  const [approving, setApproving] = useState<string | null>(null);

  /** One tap: add the suggested bus exactly as sent. Anything unclear opens the form to fix by hand instead. */
  const approve = async (r: FeedbackRow, bus: SuggestedBus) => {
    const edit = (why: string) => {
      toast.info(why);
      navigate('/add', { state: { suggested: bus, feedbackId: r.id } });
    };
    if (!bus.busName.trim()) return edit('The bus has no name — write it, then save.');
    if (bus.stops.length < 2 || !bus.stops[0]!.time) return edit('The first stop needs a time — check it, then save.');
    setApproving(r.id);
    try {
      const found: Stop[] = [];
      for (const s of bus.stops) {
        const term = s.name.trim().toLowerCase();
        const res = await api.get<{ rows: Stop[] }>(`/api/admin/stops${qs({ q: term, page: 1, limit: 50 })}`);
        const hit = res.rows.filter((x) => x.name.trim().toLowerCase() === term);
        // an unknown place, or a name shared by two places, needs a person to decide
        if (hit.length !== 1) return edit(`“${s.name}” ${hit.length ? 'matches more than one stop' : 'is not a stop yet'} — fix it, then save.`);
        found.push(hit[0]!);
      }
      const times = rollOver(bus.stops.map((s) => (s.time ? parseHHMM(s.time) : null)));
      const key = `fb-${r.id}`;
      const rows: ImportRow[] = found.map((st, i) => ({
        trip_key: key,
        route_name: `${found[0]!.name} – ${found[found.length - 1]!.name}`,
        bus_name: bus.busName.trim(),
        bus_type: bus.busType,
        bus_number: bus.busNumber || null,
        contact_phone: bus.busPhone || null,
        operator: 'Private',
        direction: 'up',
        days: bus.days,
        stop_name: st.name,
        stop_name_bn: st.name_bn,
        district: st.district,
        pincode: st.pincode ?? null,
        time_min: times[i] ?? null,
      }));
      const result = await api.post<ImportResult>('/api/admin/import', { rows });
      await api.patch(`/api/admin/feedback/${r.id}`, { status: 'resolved' });
      toast.success(`${bus.busName} approved — ${result.trip_stops_created} stop times are now in the app`);
      void load();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setApproving(null);
    }
  };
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
                        {bus.busNumber && <span className="mono">{bus.busNumber}</span>}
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
                      {bus.busPhone && <p className="muted small">Bus contact: <span className="mono">{bus.busPhone}</span></p>}
                      {bus.note && <p className="muted small">Note: {bus.note}</p>}
                      <div className="row gap wrap">
                        <button className="btn btn-primary btn-sm" disabled={approving === r.id} onClick={() => void approve(r, bus)}>
                          ✓ Approve — show in the app
                        </button>
                        <button className="btn btn-sm" onClick={() => navigate('/add', { state: { suggested: bus, feedbackId: r.id } })}>
                          ✏️ Edit first
                        </button>
                      </div>
                      <span className="muted small">মঞ্জুর (Approve) করলে তবেই বাসটা অ্যাপে দেখাবে।</span>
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
