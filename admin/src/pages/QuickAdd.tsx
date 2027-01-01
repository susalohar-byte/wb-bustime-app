import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { api, qs } from '../lib/api';
import { errorMessage } from '../lib/errors';
import { formatTime12, minToHHMM, parseHHMM, rollOver } from '../lib/time';
import { ALL_DAYS, BUS_TYPES, BUS_TYPE_LABELS, DAY_LABELS, type BusType, type ImportResult, type ImportRow, type RouteDetail, type RouteRow, type Stop } from '../lib/types';
import { ErrorBox, Loading, PageHeader, Spinner } from '../components/States';
import { StopPicker } from '../components/StopPicker';
import type { SuggestedBus } from '../lib/newBus';
import { useToast } from '../components/Toast';

interface Line {
  stop: Stop;
  /** minutes from the first stop (from the route), used to fill times automatically */
  offset: number;
  time: string;
  /** the bus does not stop here */
  skip: boolean;
}

const OPERATORS = ['Private', 'SBSTC', 'NBSTC', 'WBTC', 'CSTC'];

/**
 * One-page "add a bus" flow: pick (or build) the route, name the bus, type the time at each stop.
 * Saves through the import endpoint, so a brand-new route and its stop list are created on the fly.
 */
export function QuickAdd() {
  const toast = useToast();
  const [params] = useSearchParams();
  // a bus suggested from the app (opened from the Feedback page): the form starts filled in
  const incoming = useLocation().state as { suggested?: SuggestedBus; feedbackId?: string } | null;
  const [suggested] = useState(incoming?.suggested ?? null);
  const [feedbackId] = useState(incoming?.feedbackId ?? null);
  const [unknownStops, setUnknownStops] = useState<string[]>([]);
  const [routes, setRoutes] = useState<RouteRow[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [q, setQ] = useState('');
  const [route, setRoute] = useState<RouteRow | null>(null);
  const [newRoute, setNewRoute] = useState(false);
  const [lines, setLines] = useState<Line[]>([]);
  const [loadingStops, setLoadingStops] = useState(false);

  const [busName, setBusName] = useState('');
  const [busType, setBusType] = useState<BusType>('ordinary');
  const [operator, setOperator] = useState('Private');
  const [busNumber, setBusNumber] = useState('');
  const [fare, setFare] = useState('');
  const [phone, setPhone] = useState('');
  const [days, setDays] = useState<number[]>(ALL_DAYS);
  const [reverse, setReverse] = useState(false);
  const [start, setStart] = useState('');

  const [addReturn, setAddReturn] = useState(false);
  const [returnStart, setReturnStart] = useState('');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<{ result: ImportResult; name: string } | null>(null);

  const loadRoutes = () => {
    setLoadError(null);
    api
      .get<RouteRow[]>('/api/admin/routes')
      .then(setRoutes)
      .catch((e) => setLoadError(errorMessage(e)));
  };
  useEffect(loadRoutes, []);

  const pickRoute = async (r: RouteRow) => {
    setRoute(r);
    setNewRoute(false);
    setReverse(false);
    setLoadingStops(true);
    setError(null);
    try {
      const d = await api.get<RouteDetail>(`/api/admin/routes/${r.id}`);
      setLines(d.stops.map((s) => ({ stop: s.stop, offset: s.offset_min ?? 0, time: '', skip: false })));
    } catch (e) {
      setError(errorMessage(e));
      setRoute(null);
    } finally {
      setLoadingStops(false);
    }
  };

  useEffect(() => {
    if (!suggested) return;
    setBusName(suggested.busName);
    setBusNumber(suggested.busNumber);
    setPhone(suggested.busPhone);
    setBusType(suggested.busType);
    setDays(suggested.days);
    setNewRoute(true);
    let cancelled = false;
    void (async () => {
      const found: Line[] = [];
      const missing: string[] = [];
      for (const s of suggested.stops) {
        const term = s.name.trim().toLowerCase();
        try {
          const res = await api.get<{ rows: Stop[] }>(`/api/admin/stops${qs({ q: term, page: 1, limit: 50 })}`);
          const hit = res.rows.find((x) => x.name.trim().toLowerCase() === term || (x.name_bn ?? '').trim() === s.name.trim());
          if (hit && !found.some((l) => l.stop.id === hit.id)) found.push({ stop: hit, offset: 0, time: s.time, skip: false });
          else if (!hit) missing.push(`${s.name}${s.time ? ` (${s.time})` : ''}`);
        } catch {
          missing.push(s.name);
        }
      }
      if (cancelled) return;
      setLines(found);
      setUnknownStops(missing);
    })();
    return () => {
      cancelled = true;
    };
  }, [suggested]);

  // deep link: /add?route=<id> (from the Routes and Trips pages)
  const wanted = params.get('route');
  useEffect(() => {
    if (!wanted || !routes || route) return;
    const r = routes.find((x) => x.id === wanted);
    if (r) void pickRoute(r);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted, routes]);

  const matches = useMemo(() => {
    if (!routes) return [];
    const words = q.toLowerCase().replace(/\bto\b|[-–→,]/g, ' ').split(/\s+/).filter(Boolean);
    const list = words.length
      ? routes.filter((r) => {
          const hay = `${r.name} ${r.name_bn ?? ''} ${r.code ?? ''} ${r.stop_names ?? ''}`.toLowerCase();
          return words.every((w) => hay.includes(w));
        })
      : routes;
    return list.slice(0, 30);
  }, [routes, q]);

  const routeName = route ? route.name : lines.length >= 2 ? `${lines[0]!.stop.name} – ${lines[lines.length - 1]!.stop.name}` : '';
  const routeChosen = !!route || (newRoute && lines.length >= 2);
  const step = !routeChosen ? 1 : !busName.trim() ? 2 : 3;

  const setLine = (i: number, patch: Partial<Line>) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));

  const flip = () => {
    setReverse((r) => !r);
    setLines((ls) => {
      const total = ls.length ? ls[ls.length - 1]!.offset : 0;
      return [...ls].reverse().map((l) => ({ ...l, offset: total - l.offset, time: '' }));
    });
  };

  const fill = () => {
    const m = parseHHMM(start);
    if (m === null) return setError('Start time must look like 06:30 (24-hour clock).');
    setError(null);
    const hasOffsets = lines.some((l) => l.offset > 0);
    setLines((ls) => ls.map((l, i) => ({ ...l, time: l.skip ? '' : hasOffsets || i === 0 ? minToHHMM(m + l.offset) : l.time })));
    if (!hasOffsets) toast.info('This route has no travel minutes yet — type the time for each stop.');
  };

  const buildTrip = (key: string, ls: Line[], direction: 'up' | 'down', times: (number | null)[]): ImportRow[] =>
    ls.map((l, i) => ({
      trip_key: key,
      route_name: routeName,
      bus_name: busName.trim(),
      bus_type: busType,
      operator: operator.trim() || null,
      bus_number: busNumber.trim() || null,
      fare: fare.trim() ? Number(fare) : null,
      contact_phone: phone.trim() || null,
      direction,
      days,
      stop_name: l.stop.name,
      stop_name_bn: l.stop.name_bn,
      district: l.stop.district,
      pincode: l.stop.pincode ?? null,
      time_min: times[i] ?? null,
    }));

  const save = async () => {
    setError(null);
    const used = lines.filter((l) => !l.skip);
    if (!routeChosen) return setError('Choose a route first.');
    if (!busName.trim()) return setError('Write the bus name.');
    if (fare.trim() && !(Number(fare) >= 0)) return setError('Fare must be a number, e.g. 90.');
    if (days.length === 0) return setError('Choose at least one day.');
    if (used.length < 2) return setError('A bus needs at least two stops.');
    const parsed = used.map((l) => (l.time.trim() ? parseHHMM(l.time) : null));
    const bad = used.findIndex((l, i) => l.time.trim() && parsed[i] === null);
    if (bad >= 0) return setError(`The time at ${used[bad]!.stop.name} is not valid. Use the 24-hour clock, e.g. 13:45.`);
    if (parsed[0] === null) return setError(`Write the time the bus leaves ${used[0]!.stop.name}.`);
    const times = rollOver(parsed);

    const stamp = Date.now().toString(36);
    // "up" must match the route's own stop order; a flipped list is a "down" trip
    const rows = buildTrip(`qa-${stamp}`, used, reverse ? 'down' : 'up', times);
    if (addReturn) {
      const rs = parseHHMM(returnStart);
      if (rs === null) return setError('Write the return start time, e.g. 14:30.');
      const first = times[0]!;
      const total = Math.max(...times.filter((t): t is number => t !== null)) - first;
      const back = [...used].reverse();
      // mirror the forward journey: same gaps between stops, in the opposite order
      const backTimes = [...times].reverse().map((t) => (t === null ? null : rs + (total - (t - first))));
      rows.push(...buildTrip(`qa-${stamp}-r`, back, reverse ? 'up' : 'down', backTimes));
    }
    // the server builds a new route's stop list from the first "up" trip
    rows.sort((a, b) => Number(b.direction === 'up') - Number(a.direction === 'up'));

    setSaving(true);
    try {
      const result = await api.post<ImportResult>('/api/admin/import', { rows });
      // the suggestion is dealt with: close it in the Feedback list
      if (feedbackId) await api.patch(`/api/admin/feedback/${feedbackId}`, { status: 'resolved' }).catch(() => undefined);
      setSaved({ result, name: busName.trim() });
      toast.success(`Saved ${busName.trim()}`);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const another = (keepRoute: boolean) => {
    setSaved(null);
    setBusName('');
    setBusNumber('');
    setFare('');
    setPhone('');
    setStart('');
    setReturnStart('');
    setAddReturn(false);
    setError(null);
    if (keepRoute) {
      setLines((ls) => ls.map((l) => ({ ...l, time: '', skip: false })));
    } else {
      setRoute(null);
      setNewRoute(false);
      setLines([]);
      setQ('');
      loadRoutes();
    }
  };

  if (loadError) return <ErrorBox message={loadError} onRetry={loadRoutes} />;
  if (!routes) return <Loading />;

  if (saved) {
    return (
      <div className="card success-box">
        <div className="big">🎉</div>
        <h2>{saved.name} is saved</h2>
        <p className="muted">
          {saved.result.trips_created} bus trip(s) on <strong>{routeName}</strong> — {saved.result.trip_stops_created} stop times.
          {saved.result.routes_created > 0 ? ' A new route was created.' : ''} The app shows it right away.
        </p>
        <div className="row gap wrap" style={{ justifyContent: 'center', marginTop: 16 }}>
          <button className="btn btn-primary btn-lg" onClick={() => another(true)}>
            + Another bus on this route
          </button>
          <button className="btn btn-lg" onClick={() => another(false)}>
            + Bus on a different route
          </button>
          <Link className="btn btn-lg" to="/trips">
            See all buses
          </Link>
        </div>
      </div>
    );
  }

  return (
    <>
      <PageHeader title="Add a bus" subtitle="বাস যোগ করুন — ৩টে সহজ ধাপ: রুট → বাসের নাম → কোন স্টপে কটায়" />
      {suggested && (
        <div className="alert alert-warn" style={{ display: 'block' }}>
          <strong>অ্যাপ থেকে পাঠানো বাস।</strong> নাম, স্টপ আর সময় মিলিয়ে দেখে তবেই সেভ করুন।
          {unknownStops.length > 0 && (
            <div className="small" style={{ marginTop: 4 }}>
              এই স্টপগুলো ডেটাবেসে পাওয়া যায়নি, নিচে খুঁজে বা নতুন বানিয়ে ঠিক জায়গায় যোগ করুন: <strong>{unknownStops.join(' • ')}</strong>
            </div>
          )}
        </div>
      )}
      <div className="steps-bar">
        {['Route', 'Bus', 'Times'].map((label, i) => (
          <div key={label} className={`step-pill ${step === i + 1 ? 'on' : step > i + 1 ? 'done' : ''}`}>
            <b>{step > i + 1 ? '✓' : i + 1}</b>
            {label}
          </div>
        ))}
      </div>

      {/* ---------- 1. route ---------- */}
      <div className="card">
        <div className="qa-title">
          <b>1</b> Which route? <span className="muted small">কোন রুট</span>
        </div>
        {route ? (
          <div className="picked">
            <div>
              <strong>{route.name}</strong>
              <div className="muted small">
                {route.stop_count} stops • {route.trip_count} buses already
              </div>
            </div>
            <button className="btn btn-sm" onClick={() => another(false)}>
              Change
            </button>
          </div>
        ) : newRoute ? (
          <>
            <p className="qa-help">Add the stops one by one, in the order the bus travels. বাস যে ক্রমে যায় সেই ক্রমে স্টপ যোগ করুন।</p>
            {lines.length > 0 && (
              <div className="stop-times" style={{ marginBottom: 12 }}>
                {lines.map((l, i) => (
                  <div className="stop-time" key={l.stop.id}>
                    <span className="st-dot" />
                    <div className="st-name">
                      {l.stop.name}
                      <small>{[l.stop.name_bn, l.stop.district, l.stop.pincode].filter(Boolean).join(' • ')}</small>
                    </div>
                    <span />
                    <button className="icon-btn danger" title="Remove" onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))}>
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            )}
            <StopPicker
              excludeIds={lines.map((l) => l.stop.id)}
              placeholder={lines.length === 0 ? 'Search the first stop…' : 'Search the next stop…'}
              onPick={(s) => setLines((ls) => [...ls, { stop: s, offset: 0, time: '', skip: false }])}
            />
            <div className="row gap" style={{ marginTop: 12 }}>
              {lines.length >= 2 && <span className="badge badge-teal">Route: {routeName}</span>}
              <span className="spacer" />
              <button className="btn btn-sm" onClick={() => another(false)}>
                ← Pick an existing route
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="qa-help">Type two place names, e.g. “bankura medinipur”. দুটো জায়গার নাম লিখুন।</p>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search route or stop name…" autoFocus />
            <div className="route-results">
              {matches.map((r) => (
                <button key={r.id} className="route-opt" onClick={() => void pickRoute(r)}>
                  <strong>{r.name}</strong>
                  <span>
                    {r.stop_count} stops • {r.trip_count} buses
                  </span>
                </button>
              ))}
              {matches.length === 0 && <div className="muted">No route matches “{q}”.</div>}
            </div>
            <button
              className="btn btn-lime"
              style={{ marginTop: 12 }}
              onClick={() => {
                setNewRoute(true);
                setLines([]);
              }}>
              + My route is not in the list — make a new one
            </button>
          </>
        )}
        {loadingStops && <Loading text="Loading stops…" />}
      </div>

      {/* ---------- 2. bus ---------- */}
      {routeChosen && (
        <div className="card">
          <div className="qa-title">
            <b>2</b> The bus <span className="muted small">বাসের তথ্য</span>
          </div>
          <div className="form-grid">
            <label className="field span-2">
              <span>Bus name (বাসের নাম) *</span>
              <input value={busName} onChange={(e) => setBusName(e.target.value)} placeholder="e.g. Maa Tara" />
            </label>
            <label className="field">
              <span>Bus number (গাড়ির নম্বর)</span>
              <input value={busNumber} onChange={(e) => setBusNumber(e.target.value.toUpperCase())} placeholder="WB67A1234" />
            </label>
            <label className="field">
              <span>Full fare ₹ (পুরো পথের ভাড়া)</span>
              <input value={fare} onChange={(e) => setFare(e.target.value)} inputMode="decimal" placeholder="90" />
            </label>
            <label className="field span-2">
              <span>Contact phone (বাসের ফোন)</span>
              <input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" placeholder="Optional" />
              <small className="hint">অ্যাপে সবাই এই নম্বর দেখতে পাবে। মালিক রাজি থাকলে তবেই দিন।</small>
            </label>
            <div className="field span-2">
              <span>Type</span>
              <div className="chips">
                {BUS_TYPES.map((t) => (
                  <button key={t} type="button" className={`chip ${busType === t ? 'on' : ''}`} onClick={() => setBusType(t)}>
                    {BUS_TYPE_LABELS[t]}
                  </button>
                ))}
              </div>
            </div>
            <div className="field span-2">
              <span>Operator (মালিক / সংস্থা)</span>
              <div className="chips">
                {OPERATORS.map((o) => (
                  <button key={o} type="button" className={`chip ${operator === o ? 'on' : ''}`} onClick={() => setOperator(o)}>
                    {o}
                  </button>
                ))}
                <input
                  style={{ width: 170 }}
                  value={OPERATORS.includes(operator) ? '' : operator}
                  onChange={(e) => setOperator(e.target.value)}
                  placeholder="Other…"
                />
              </div>
            </div>
            <div className="field span-2">
              <span>Runs on (কোন কোন দিন)</span>
              <div className="chips">
                <button type="button" className={`chip ${days.length === 7 ? 'on' : ''}`} onClick={() => setDays(ALL_DAYS)}>
                  ✓ All days (সব দিন)
                </button>
                {DAY_LABELS.map((d, i) => (
                  <button
                    key={d}
                    type="button"
                    className={`chip ${days.length < 7 && days.includes(i) ? 'on' : ''}`}
                    onClick={() =>
                      setDays((cur) => {
                        const base = cur.length === 7 ? [] : cur;
                        return base.includes(i) ? base.filter((x) => x !== i) : [...base, i].sort();
                      })
                    }>
                    {d}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ---------- 3. times ---------- */}
      {routeChosen && lines.length >= 2 && (
        <div className="card">
          <div className="qa-title">
            <b>3</b> Time at each stop <span className="muted small">কোন স্টপে কটায়</span>
          </div>
          <p className="qa-help">
            24-hour clock (1:45 PM = 13:45). Leave a time empty if you do not know it. Press ✕ if the bus does not stop there.
          </p>
          <div className="fill-bar">
            <label className="field">
              <span>Leaves {lines[0]!.stop.name} at</span>
              <input value={start} onChange={(e) => setStart(e.target.value)} placeholder="06:30" inputMode="numeric" />
            </label>
            <button className="btn btn-primary" onClick={fill}>
              ⚡ Fill all times
            </button>
            <button className="btn" onClick={flip} title="Start from the other end of the route">
              ⇅ Opposite direction
            </button>
          </div>
          <div className="stop-times">
            {lines.map((l, i) => {
              const m = l.time.trim() ? parseHHMM(l.time) : null;
              return (
                <div className={`stop-time ${l.skip ? 'off' : ''}`} key={l.stop.id}>
                  <span className="st-dot" />
                  <div className="st-name">
                    {l.stop.name}
                    <small>{l.skip ? 'does not stop here' : m !== null ? formatTime12(m) : [l.stop.name_bn, l.stop.district, l.stop.pincode].filter(Boolean).join(' • ')}</small>
                  </div>
                  <input
                    className={l.time.trim() && m === null ? 'invalid' : ''}
                    value={l.time}
                    disabled={l.skip}
                    onChange={(e) => setLine(i, { time: e.target.value })}
                    placeholder="--:--"
                    inputMode="numeric"
                    aria-label={`Time at ${l.stop.name}`}
                  />
                  <button
                    className="icon-btn"
                    title={l.skip ? 'The bus stops here' : 'The bus does not stop here'}
                    onClick={() => setLine(i, { skip: !l.skip, time: '' })}>
                    {l.skip ? '↺' : '✕'}
                  </button>
                </div>
              );
            })}
          </div>

          <label className="toggle-row" style={{ marginTop: 16 }}>
            <span className="switch">
              <input type="checkbox" checked={addReturn} onChange={(e) => setAddReturn(e.target.checked)} />
              <span />
            </span>
            <span>
              Also add the return bus (ফেরার বাস)
              <span className="hint block">Same stops in the opposite order, with the same travel time between stops.</span>
            </span>
          </label>
          {addReturn && (
            <label className="field" style={{ maxWidth: 240, marginTop: 10 }}>
              <span>Leaves {lines[lines.length - 1]!.stop.name} at</span>
              <input value={returnStart} onChange={(e) => setReturnStart(e.target.value)} placeholder="14:30" inputMode="numeric" />
            </label>
          )}
        </div>
      )}

      {error && <div className="alert alert-error">{error}</div>}
      {routeChosen && (
        <button className="btn btn-primary btn-lg" disabled={saving} onClick={() => void save()}>
          {saving && <Spinner small />} Save bus
        </button>
      )}
    </>
  );
}
