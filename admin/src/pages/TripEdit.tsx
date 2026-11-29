import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { errorMessage } from '../lib/errors';
import { dayOffset, findSuspiciousGap, formatDuration, minToHHMM, parseHHMM, rollOver } from '../lib/time';
import { nn, numOrNull } from '../lib/util';
import { firstTime } from '../lib/trips';
import { ALL_DAYS, BUS_TYPES, BUS_TYPE_LABELS, DAY_LABELS, type BusType, type Direction, type Route, type Stop, type Trip } from '../lib/types';
import { Badge, Empty, ErrorBox, Loading, PageHeader, Spinner } from '../components/States';
import { StopPicker } from '../components/StopPicker';
import { DuplicateTripModal } from '../components/DuplicateTripModal';
import { useConfirm } from '../components/Confirm';
import { useToast } from '../components/Toast';

interface TimeRow {
  key: string;
  stop: Pick<Stop, 'id' | 'name' | 'district'>;
  arr: string;
  dep: string;
}

interface TsJoined {
  seq: number;
  arr_min: number | null;
  dep_min: number | null;
  stop: Pick<Stop, 'id' | 'name' | 'district'>;
}

let k = 0;
const nk = () => `t${++k}`;

interface DetailsForm {
  route_id: string;
  bus_name: string;
  bus_number: string;
  operator: string;
  bus_type: BusType;
  direction: Direction;
  days: number[];
  fare: string;
  contact_phone: string;
  notes: string;
  is_active: boolean;
}

const emptyForm = (routeId: string): DetailsForm => ({
  route_id: routeId,
  bus_name: '',
  bus_number: '',
  operator: '',
  bus_type: 'ordinary',
  direction: 'up',
  days: [...ALL_DAYS],
  fare: '',
  contact_phone: '',
  notes: '',
  is_active: true,
});

/** Parse the editor rows into minute values, rolling over midnight. */
function rowsToMinutes(rows: TimeRow[]): { ok: true; values: { arr: number | null; dep: number | null }[] } | { ok: false; error: string } {
  const flat: (number | null)[] = [];
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i]!;
    const a = r.arr.trim() ? parseHHMM(r.arr) : null;
    const d = r.dep.trim() ? parseHHMM(r.dep) : null;
    if (r.arr.trim() && a === null) return { ok: false, error: `Row ${i + 1} (${r.stop.name}): invalid arrival “${r.arr}”. Use HH:MM.` };
    if (r.dep.trim() && d === null) return { ok: false, error: `Row ${i + 1} (${r.stop.name}): invalid departure “${r.dep}”. Use HH:MM.` };
    if (a === null && d === null) return { ok: false, error: `Row ${i + 1} (${r.stop.name}): enter an arrival or a departure time.` };
    flat.push(a, d);
  }
  const rolled = rollOver(flat);
  const bad = findSuspiciousGap(rolled);
  if (bad >= 0) {
    const r = rows[Math.floor(bad / 2)]!;
    return {
      ok: false,
      error: `Row ${Math.floor(bad / 2) + 1} (${r.stop.name}): ${bad % 2 ? 'departure' : 'arrival'} is more than 12 hours after the previous time — is a time earlier than the one before it?`,
    };
  }
  const values = rows.map((_, i) => ({ arr: rolled[i * 2] ?? null, dep: rolled[i * 2 + 1] ?? null }));
  return { ok: true, values };
}

export function TripEdit() {
  const { id } = useParams<{ id: string }>();
  const [params] = useSearchParams();
  const isNew = !id;
  const navigate = useNavigate();
  const toast = useToast();
  const confirm = useConfirm();

  const [routes, setRoutes] = useState<Route[]>([]);
  const [trip, setTrip] = useState<Trip | null>(null);
  const [form, setForm] = useState<DetailsForm>(emptyForm(params.get('route') ?? ''));
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [routeStopCount, setRouteStopCount] = useState<number | null>(null);

  // new-trip auto generate
  const [newStart, setNewStart] = useState('');

  // timings
  const [rows, setRows] = useState<TimeRow[]>([]);
  const [timesDirty, setTimesDirty] = useState(false);
  const [timesError, setTimesError] = useState<string | null>(null);
  const [savingTimes, setSavingTimes] = useState(false);
  const [genStart, setGenStart] = useState('');
  const [genDir, setGenDir] = useState<Direction>('up');
  const [generating, setGenerating] = useState(false);
  const [shiftBy, setShiftBy] = useState('');
  const [showDup, setShowDup] = useState(false);

  const loadTimes = useCallback(async (tripId: string) => {
    const ts = await supabase
      .from('trip_stops')
      .select('seq, arr_min, dep_min, stop:stops(id, name, district)')
      .eq('trip_id', tripId)
      .order('seq');
    if (ts.error) throw ts.error;
    const list = (ts.data ?? []) as unknown as TsJoined[];
    setRows(list.map((x) => ({ key: nk(), stop: x.stop, arr: minToHHMM(x.arr_min), dep: minToHHMM(x.dep_min) })));
    setTimesDirty(false);
    const f = firstTime(list);
    if (f !== null) setGenStart(minToHHMM(f));
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const r = await supabase.from('routes').select('*').order('name');
      if (r.error) throw r.error;
      setRoutes((r.data ?? []) as Route[]);
      if (id) {
        const t = await supabase.from('trips').select('*').eq('id', id).single();
        if (t.error) throw t.error;
        const tr = t.data as Trip;
        setTrip(tr);
        setForm({
          route_id: tr.route_id,
          bus_name: tr.bus_name ?? '',
          bus_number: tr.bus_number ?? '',
          operator: tr.operator ?? '',
          bus_type: tr.bus_type,
          direction: tr.direction,
          days: tr.days ?? [],
          fare: tr.fare === null ? '' : String(tr.fare),
          contact_phone: tr.contact_phone ?? '',
          notes: tr.notes ?? '',
          is_active: tr.is_active,
        });
        setGenDir(tr.direction);
        await loadTimes(tr.id);
      }
    } catch (e) {
      setLoadError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [id, loadTimes]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!form.route_id) {
      setRouteStopCount(null);
      return;
    }
    supabase
      .from('route_stops')
      .select('*', { count: 'exact', head: true })
      .eq('route_id', form.route_id)
      .then(({ count }) => setRouteStopCount(count ?? 0));
  }, [form.route_id]);

  const route = useMemo(() => routes.find((r) => r.id === form.route_id) ?? null, [routes, form.route_id]);

  const set = <K extends keyof DetailsForm>(key: K, v: DetailsForm[K]) => setForm((f) => ({ ...f, [key]: v }));
  const toggleDay = (d: number) =>
    set('days', form.days.includes(d) ? form.days.filter((x) => x !== d) : [...form.days, d].sort((a, b) => a - b));

  const saveDetails = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!form.route_id) return setFormError('Choose a route.');
    if (form.days.length === 0) return setFormError('Select at least one running day.');
    const fare = numOrNull(form.fare);
    if (form.fare.trim() && (fare === null || fare < 0)) return setFormError('Fare must be a positive number.');
    let startMin: number | null = null;
    if (isNew && newStart.trim()) {
      startMin = parseHHMM(newStart);
      if (startMin === null) return setFormError('Start time must be HH:MM (24-hour).');
      if (!routeStopCount) return setFormError('This route has no stops yet, so times cannot be generated. Add stops to the route first, or leave start time blank.');
    }
    const payload = {
      route_id: form.route_id,
      bus_name: nn(form.bus_name),
      bus_number: nn(form.bus_number),
      operator: nn(form.operator),
      bus_type: form.bus_type,
      direction: form.direction,
      days: form.days,
      fare,
      contact_phone: nn(form.contact_phone),
      notes: nn(form.notes),
      is_active: form.is_active,
    };
    setSaving(true);
    if (isNew) {
      const ins = await supabase.from('trips').insert(payload).select().single();
      if (ins.error) {
        setSaving(false);
        return setFormError(errorMessage(ins.error));
      }
      const created = ins.data as Trip;
      if (startMin !== null) {
        const g = await supabase.rpc('generate_trip_stops', {
          p_trip: created.id,
          p_start_min: startMin,
          p_reverse: form.direction === 'down',
        });
        if (g.error) toast.error(`Trip created, but generating times failed: ${errorMessage(g.error)}`);
        else toast.success(`Trip created with ${String(g.data)} stop times`);
      } else toast.success('Trip created — now add its timings');
      setSaving(false);
      navigate(`/trips/${created.id}`, { replace: true });
      return;
    }
    const up = await supabase.from('trips').update(payload).eq('id', id).select().single();
    setSaving(false);
    if (up.error) return setFormError(errorMessage(up.error));
    setTrip(up.data as Trip);
    toast.success('Trip details saved');
  };

  const generate = async () => {
    if (!id) return;
    setTimesError(null);
    const m = parseHHMM(genStart);
    if (m === null) return setTimesError('Enter the start time as HH:MM (24-hour).');
    if (!routeStopCount) return setTimesError('This route has no stops. Add stops (with offsets) on the route page first.');
    if (rows.length > 0) {
      const ok = await confirm({
        title: 'Replace timings?',
        message: 'This replaces all current stop timings of this trip with times generated from the route offsets.',
        confirmText: 'Generate',
        danger: false,
      });
      if (!ok) return;
    }
    setGenerating(true);
    const g = await supabase.rpc('generate_trip_stops', { p_trip: id, p_start_min: m, p_reverse: genDir === 'down' });
    if (g.error) {
      setGenerating(false);
      return setTimesError(errorMessage(g.error));
    }
    try {
      await loadTimes(id);
      setForm((f) => ({ ...f, direction: genDir }));
      setTrip((t) => (t ? { ...t, direction: genDir } : t));
      toast.success(`Generated ${String(g.data)} stop times (${genDir === 'up' ? 'Up' : 'Down'} from ${minToHHMM(m)})`);
    } catch (e) {
      setTimesError(errorMessage(e));
    } finally {
      setGenerating(false);
    }
  };

  const updRows = (next: TimeRow[]) => {
    setRows(next);
    setTimesDirty(true);
  };
  const setTime = (i: number, field: 'arr' | 'dep', v: string) => updRows(rows.map((r, j) => (j === i ? { ...r, [field]: v } : r)));
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= rows.length) return;
    const next = rows.slice();
    const a = next[i]!;
    next[i] = next[j]!;
    next[j] = a;
    updRows(next);
  };
  const addStop = (s: Stop) => {
    const last = rows[rows.length - 1];
    const t = last ? last.dep || last.arr : '';
    updRows([...rows, { key: nk(), stop: { id: s.id, name: s.name, district: s.district }, arr: t, dep: t }]);
  };
  const copyArrToDep = () => updRows(rows.map((r) => ({ ...r, dep: r.arr || r.dep })));
  const applyShift = () => {
    const n = Number(shiftBy);
    if (!Number.isInteger(n) || n === 0) return setTimesError('Shift must be a whole number of minutes (e.g. 15 or -10).');
    const parsed = rowsToMinutes(rows);
    if (!parsed.ok) return setTimesError(parsed.error);
    setTimesError(null);
    const sh = (v: number | null) => (v === null ? '' : minToHHMM(((v + n) % 1440 + 1440) % 1440));
    updRows(rows.map((r, i) => ({ ...r, arr: sh(parsed.values[i]!.arr), dep: sh(parsed.values[i]!.dep) })));
    setShiftBy('');
  };

  const preview = useMemo(() => rowsToMinutes(rows), [rows]);

  const saveTimes = async () => {
    if (!id) return;
    setTimesError(null);
    const parsed = rowsToMinutes(rows);
    if (!parsed.ok) return setTimesError(parsed.error);
    setSavingTimes(true);
    // Single atomic RPC: old timings are only replaced if the new ones are valid.
    const { error } = await supabase.rpc('replace_trip_stops', {
      p_trip: id,
      p_rows: rows.map((r, i) => ({ stop_id: r.stop.id, arr_min: parsed.values[i]!.arr, dep_min: parsed.values[i]!.dep })),
    });
    if (error) {
      setSavingTimes(false);
      return setTimesError(errorMessage(error));
    }
    setSavingTimes(false);
    setTimesDirty(false);
    toast.success(`Saved ${rows.length} stop times`);
  };

  const deleteTrip = async () => {
    if (!trip) return;
    const ok = await confirm({ title: 'Delete trip?', message: 'Delete this trip and all of its stop timings? This cannot be undone.' });
    if (!ok) return;
    const { error } = await supabase.from('trips').delete().eq('id', trip.id);
    if (error) return toast.error(errorMessage(error));
    toast.success('Trip deleted');
    navigate(`/trips?route=${trip.route_id}`);
  };

  if (loading) return <Loading />;
  if (loadError) return <ErrorBox message={loadError} onRetry={() => void load()} />;

  const backTo = form.route_id ? `/trips?route=${form.route_id}` : '/trips';
  const firstMin = preview.ok && preview.values[0] ? preview.values[0].dep ?? preview.values[0].arr : null;
  const lastV = preview.ok ? preview.values[preview.values.length - 1] : undefined;
  const lastMin = lastV ? lastV.arr ?? lastV.dep : null;

  return (
    <>
      <PageHeader
        title={isNew ? 'New trip' : `${trip?.bus_name || 'Trip'}${firstMin !== null ? ` · ${minToHHMM(firstMin)}` : ''}`}
        subtitle={
          <Link to={backTo} className="muted">
            ← {route ? `Trips on ${route.name}` : 'All trips'}
          </Link>
        }
        actions={
          !isNew && (
            <>
              <button className="btn" onClick={() => setShowDup(true)} disabled={timesDirty} title={timesDirty ? 'Save timings first' : ''}>
                Duplicate with new time
              </button>
              <button className="btn btn-danger-ghost" onClick={() => void deleteTrip()}>
                Delete trip
              </button>
            </>
          )
        }
      />

      <div className="card">
        <h2 className="card-title">Bus details</h2>
        <form onSubmit={saveDetails} className="form-grid">
          {formError && <div className="alert alert-error span-2">{formError}</div>}
          <label className="field span-2">
            <span>Route *</span>
            <select value={form.route_id} onChange={(e) => set('route_id', e.target.value)} disabled={!isNew} required>
              <option value="">— Select route —</option>
              {routes.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                  {r.code ? ` (${r.code})` : ''}
                </option>
              ))}
            </select>
            {!isNew && <small className="hint">The route of an existing trip can't be changed — duplicate or create a new trip instead.</small>}
            {routeStopCount === 0 && (
              <small className="hint text-warn">
                This route has no stops yet. <Link to={`/routes/${form.route_id}`}>Add stops to the route</Link> to auto-generate timings.
              </small>
            )}
          </label>
          <label className="field">
            <span>Bus name</span>
            <input value={form.bus_name} onChange={(e) => set('bus_name', e.target.value)} placeholder="Maa Tara" />
          </label>
          <label className="field">
            <span>Bus number</span>
            <input value={form.bus_number} onChange={(e) => set('bus_number', e.target.value)} placeholder="WB 67 A 1234" />
          </label>
          <label className="field">
            <span>Operator</span>
            <input value={form.operator} onChange={(e) => set('operator', e.target.value)} placeholder="SBSTC / private owner" />
          </label>
          <label className="field">
            <span>Bus type</span>
            <select value={form.bus_type} onChange={(e) => set('bus_type', e.target.value as BusType)}>
              {BUS_TYPES.map((b) => (
                <option key={b} value={b}>
                  {BUS_TYPE_LABELS[b]}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Direction</span>
            <select value={form.direction} onChange={(e) => set('direction', e.target.value as Direction)}>
              <option value="up">Up (route order)</option>
              <option value="down">Down (reverse)</option>
            </select>
          </label>
          <label className="field">
            <span>Fare (₹)</span>
            <input value={form.fare} onChange={(e) => set('fare', e.target.value)} inputMode="decimal" placeholder="85" />
          </label>
          <div className="field span-2">
            <span>Running days</span>
            <div className="days">
              {DAY_LABELS.map((lbl, d) => (
                <label key={d} className={`day ${form.days.includes(d) ? 'on' : ''}`}>
                  <input type="checkbox" checked={form.days.includes(d)} onChange={() => toggleDay(d)} />
                  {lbl}
                </label>
              ))}
              <button type="button" className="btn btn-sm" onClick={() => set('days', [...ALL_DAYS])}>
                Daily
              </button>
              <button type="button" className="btn btn-sm" onClick={() => set('days', [1, 2, 3, 4, 5, 6])}>
                Mon–Sat
              </button>
            </div>
          </div>
          <label className="field">
            <span>Contact phone</span>
            <input value={form.contact_phone} onChange={(e) => set('contact_phone', e.target.value)} inputMode="tel" placeholder="+91…" />
          </label>
          <label className="field">
            <span>Notes</span>
            <input value={form.notes} onChange={(e) => set('notes', e.target.value)} placeholder="Via bypass on Sundays…" />
          </label>
          {isNew && (
            <label className="field span-2">
              <span>First departure (optional, HH:MM) — auto-generate times from route offsets</span>
              <input value={newStart} onChange={(e) => setNewStart(e.target.value)} placeholder="06:30" />
            </label>
          )}
          <div className="row gap span-2">
            <label className="check">
              <input type="checkbox" checked={form.is_active} onChange={(e) => set('is_active', e.target.checked)} />
              <span>Active (shown in the app)</span>
            </label>
            <span className="spacer" />
            <button className="btn btn-primary" disabled={saving}>
              {saving && <Spinner small />} {isNew ? 'Create trip' : 'Save details'}
            </button>
          </div>
        </form>
      </div>

      {!isNew && (
        <div className="card">
          <div className="card-head">
            <div>
              <h2 className="card-title">Stop timings</h2>
              <p className="muted small">
                24-hour HH:MM. Times that go past midnight automatically count as the next day (+1d).
              </p>
            </div>
            {firstMin !== null && lastMin !== null && (
              <Badge tone="blue">
                {minToHHMM(firstMin)} → {minToHHMM(lastMin)} · {formatDuration(lastMin - firstMin)}
              </Badge>
            )}
          </div>

          <div className="gen-panel">
            <strong>Auto-generate times</strong>
            <input className="time-input" value={genStart} onChange={(e) => setGenStart(e.target.value)} placeholder="HH:MM" />
            <select value={genDir} onChange={(e) => setGenDir(e.target.value as Direction)}>
              <option value="up">Up (route order)</option>
              <option value="down">Down (reverse order)</option>
            </select>
            <button className="btn btn-primary btn-sm" onClick={() => void generate()} disabled={generating}>
              {generating && <Spinner small />} Generate
            </button>
            <span className="muted small">Uses the route's stop offsets ({routeStopCount ?? '…'} stops).</span>
          </div>

          {timesError && <div className="alert alert-error">{timesError}</div>}

          {rows.length === 0 ? (
            <Empty title="No timings yet">Use “Auto-generate” above, or add stops manually below.</Empty>
          ) : (
            <div className="table-wrap">
              <table className="table compact">
                <thead>
                  <tr>
                    <th style={{ width: 44 }}>#</th>
                    <th>Stop</th>
                    <th style={{ width: 150 }}>Arrival</th>
                    <th style={{ width: 150 }}>Departure</th>
                    <th className="right" style={{ width: 140 }}>
                      Edit
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => {
                    const v = preview.ok ? preview.values[i] : undefined;
                    const arrBad = r.arr.trim() !== '' && parseHHMM(r.arr) === null;
                    const depBad = r.dep.trim() !== '' && parseHHMM(r.dep) === null;
                    return (
                      <tr key={r.key}>
                        <td className="muted">{i + 1}</td>
                        <td>
                          <strong>{r.stop.name}</strong>
                          {r.stop.district && <span className="muted small"> · {r.stop.district}</span>}
                        </td>
                        <td>
                          <div className="input-suffix">
                            <input
                              className={`time-input ${arrBad ? 'invalid' : ''}`}
                              value={r.arr}
                              onChange={(e) => setTime(i, 'arr', e.target.value)}
                              placeholder="—"
                            />
                            {v && v.arr !== null && dayOffset(v.arr) > 0 && <span className="day-tag">+{dayOffset(v.arr)}d</span>}
                          </div>
                        </td>
                        <td>
                          <div className="input-suffix">
                            <input
                              className={`time-input ${depBad ? 'invalid' : ''}`}
                              value={r.dep}
                              onChange={(e) => setTime(i, 'dep', e.target.value)}
                              placeholder="—"
                            />
                            {v && v.dep !== null && dayOffset(v.dep) > 0 && <span className="day-tag">+{dayOffset(v.dep)}d</span>}
                          </div>
                        </td>
                        <td className="right nowrap">
                          <button className="icon-btn" onClick={() => move(i, -1)} disabled={i === 0} title="Move up">
                            ↑
                          </button>
                          <button className="icon-btn" onClick={() => move(i, 1)} disabled={i === rows.length - 1} title="Move down">
                            ↓
                          </button>
                          <button className="icon-btn danger" onClick={() => updRows(rows.filter((_, j) => j !== i))} title="Remove stop">
                            ✕
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <div className="editor-footer">
            <div className="picker-wrap">
              <StopPicker onPick={addStop} excludeIds={rows.map((r) => r.stop.id)} placeholder="Add a stop manually…" />
            </div>
            <div className="row gap-sm">
              <input className="num" value={shiftBy} onChange={(e) => setShiftBy(e.target.value)} placeholder="±min" />
              <button className="btn btn-sm" onClick={applyShift} disabled={rows.length === 0}>
                Shift all
              </button>
              <button className="btn btn-sm" onClick={copyArrToDep} disabled={rows.length === 0} title="Set departure = arrival">
                Dep = Arr
              </button>
            </div>
            <button className="btn btn-primary" onClick={() => void saveTimes()} disabled={savingTimes || !timesDirty}>
              {savingTimes && <Spinner small />} {timesDirty ? 'Save timings' : 'Saved'}
            </button>
          </div>
        </div>
      )}

      {showDup && trip && (
        <DuplicateTripModal
          tripId={trip.id}
          label={trip.bus_name || 'this trip'}
          currentStart={firstMin}
          onClose={() => setShowDup(false)}
          onDone={(newId) => {
            setShowDup(false);
            navigate(`/trips/${newId}`);
          }}
        />
      )}
    </>
  );
}
