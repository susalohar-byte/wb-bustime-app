import { Fragment, useRef, useState, type ChangeEvent } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { errorMessage } from '../lib/errors';
import { downloadText } from '../lib/csv';
import { CSV_COLUMNS, parseImportCsv, sampleCsv, stopKey, type ParseResult, type ParsedTrip } from '../lib/importCsv';
import { formatTimeLabel } from '../lib/time';
import { daysLabel } from '../lib/util';
import type { Stop } from '../lib/types';
import { Badge, Empty, PageHeader, Spinner } from '../components/States';
import { useConfirm } from '../components/Confirm';
import { useToast } from '../components/Toast';

interface Summary {
  stopsCreated: number;
  stopsUpdated: number;
  routesCreated: number;
  routeStopsCreated: number;
  routesWithStopsCreated: string[];
  tripsCreated: number;
  tripStopsCreated: number;
  failures: string[];
}

const PAGE = 1000;

async function fetchAllStops(): Promise<Stop[]> {
  const out: Stop[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase.from('stops').select('*').order('id').range(from, from + PAGE - 1);
    if (error) throw error;
    out.push(...((data ?? []) as Stop[]));
    if (!data || data.length < PAGE) break;
  }
  return out;
}

export function ImportPage() {
  const toast = useToast();
  const confirm = useConfirm();
  const fileRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [parsed, setParsed] = useState<ParseResult | null>(null);
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState<{ step: string; done: number; total: number }>({ step: '', done: 0, total: 0 });
  const [log, setLog] = useState<string[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);

  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setSummary(null);
    setLog([]);
    setFileName(f.name);
    try {
      const text = await f.text();
      setParsed(parseImportCsv(text));
    } catch (err) {
      toast.error(`Could not read file: ${errorMessage(err)}`);
    }
  };

  const reset = () => {
    setParsed(null);
    setFileName(null);
    setSummary(null);
    setLog([]);
    if (fileRef.current) fileRef.current.value = '';
  };

  const validTrips = parsed?.trips.filter((t) => t.errors.length === 0) ?? [];
  const invalidTrips = parsed?.trips.filter((t) => t.errors.length > 0) ?? [];

  const addLog = (m: string) => setLog((l) => [...l, m]);

  const runImport = async () => {
    if (!parsed || validTrips.length === 0) return;
    if (invalidTrips.length > 0) {
      const ok = await confirm({
        title: 'Skip invalid trips?',
        message: `${invalidTrips.length} trip(s) have errors and will be skipped. Import the ${validTrips.length} valid trip(s)?`,
        confirmText: 'Import valid trips',
        danger: false,
      });
      if (!ok) return;
    }
    setImporting(true);
    setSummary(null);
    setLog([]);
    const s: Summary = {
      stopsCreated: 0,
      stopsUpdated: 0,
      routesCreated: 0,
      routeStopsCreated: 0,
      routesWithStopsCreated: [],
      tripsCreated: 0,
      tripStopsCreated: 0,
      failures: [],
    };
    try {
      // ---------- 1. Stops ----------
      setProgress({ step: 'Matching stops', done: 0, total: 1 });
      const existing = await fetchAllStops();
      const byKey = new Map<string, Stop>();
      const byName = new Map<string, Stop[]>();
      for (const st of existing) {
        byKey.set(stopKey(st.name, st.district), st);
        const n = st.name.trim().toLowerCase();
        byName.set(n, [...(byName.get(n) ?? []), st]);
      }
      const wanted = new Map<string, { name: string; name_bn: string | null; district: string | null }>();
      for (const t of validTrips)
        for (const st of t.stops) {
          const k = stopKey(st.name, st.district);
          const w = wanted.get(k);
          if (!w) wanted.set(k, { name: st.name, name_bn: st.name_bn, district: st.district });
          else if (!w.name_bn && st.name_bn) w.name_bn = st.name_bn;
        }
      const resolved = new Map<string, string>(); // csv key -> stop id
      const toCreate: { key: string; name: string; name_bn: string | null; district: string | null }[] = [];
      const toUpdateBn: { id: string; name_bn: string }[] = [];
      for (const [k, w] of wanted) {
        let match = byKey.get(k);
        if (!match && !w.district) {
          const same = byName.get(w.name.trim().toLowerCase()) ?? [];
          if (same.length === 1) match = same[0];
        }
        if (match) {
          resolved.set(k, match.id);
          if (w.name_bn && !match.name_bn) toUpdateBn.push({ id: match.id, name_bn: w.name_bn });
        } else toCreate.push({ key: k, ...w });
      }
      setProgress({ step: 'Creating stops', done: 0, total: toCreate.length });
      for (let i = 0; i < toCreate.length; i += 200) {
        const chunk = toCreate.slice(i, i + 200);
        const { data, error } = await supabase
          .from('stops')
          .insert(chunk.map((c) => ({ name: c.name, name_bn: c.name_bn, district: c.district })))
          .select('id, name, district');
        if (error) throw new Error(`Creating stops failed: ${errorMessage(error)}`);
        for (const row of (data ?? []) as Pick<Stop, 'id' | 'name' | 'district'>[]) resolved.set(stopKey(row.name, row.district), row.id);
        s.stopsCreated += data?.length ?? 0;
        setProgress({ step: 'Creating stops', done: Math.min(i + 200, toCreate.length), total: toCreate.length });
      }
      for (const u of toUpdateBn) {
        const { error } = await supabase.from('stops').update({ name_bn: u.name_bn }).eq('id', u.id);
        if (!error) s.stopsUpdated++;
      }
      addLog(`Stops: ${s.stopsCreated} created, ${wanted.size - s.stopsCreated} matched existing, ${s.stopsUpdated} got a Bengali name.`);

      // ---------- 2. Routes ----------
      setProgress({ step: 'Matching routes', done: 0, total: 1 });
      const rr = await supabase.from('routes').select('id, name');
      if (rr.error) throw rr.error;
      const routeIds = new Map<string, string>();
      for (const r of (rr.data ?? []) as { id: string; name: string }[]) {
        const k = r.name.trim().toLowerCase();
        if (!routeIds.has(k)) routeIds.set(k, r.id);
      }
      const routeNames = new Map<string, string>();
      for (const t of validTrips) routeNames.set(t.route_name.trim().toLowerCase(), t.route_name.trim());
      for (const [k, name] of routeNames) {
        if (routeIds.has(k)) continue;
        const { data, error } = await supabase.from('routes').insert({ name }).select('id').single();
        if (error) throw new Error(`Creating route “${name}” failed: ${errorMessage(error)}`);
        routeIds.set(k, (data as { id: string }).id);
        s.routesCreated++;
      }
      addLog(`Routes: ${s.routesCreated} created, ${routeNames.size - s.routesCreated} existing.`);

      // ---------- 3. Route stops for routes that have none ----------
      const hasStops = new Set<string>();
      for (const k of routeNames.keys()) {
        const rid = routeIds.get(k)!;
        const { count, error } = await supabase.from('route_stops').select('*', { count: 'exact', head: true }).eq('route_id', rid);
        if (error) throw error;
        if ((count ?? 0) > 0) hasStops.add(rid);
      }
      for (const [k, name] of routeNames) {
        const rid = routeIds.get(k)!;
        if (hasStops.has(rid)) continue;
        const tripsOfRoute = validTrips.filter((t) => t.route_name.trim().toLowerCase() === k);
        const template: ParsedTrip | undefined = tripsOfRoute.find((t) => t.direction === 'up') ?? tripsOfRoute[0];
        if (!template) continue;
        const t0 = template.stops[0]!.time;
        let list = template.stops.map((st) => ({ stop_id: resolved.get(stopKey(st.name, st.district))!, offset: st.time - t0 }));
        if (template.direction === 'down') {
          const total = list[list.length - 1]!.offset;
          list = list.reverse().map((x) => ({ ...x, offset: total - x.offset }));
        }
        const payload = list.map((x, i) => ({ route_id: rid, stop_id: x.stop_id, seq: i + 1, offset_min: x.offset }));
        const { error } = await supabase.from('route_stops').insert(payload);
        if (error) s.failures.push(`Route stops for “${name}”: ${errorMessage(error)}`);
        else {
          s.routeStopsCreated += payload.length;
          s.routesWithStopsCreated.push(name);
        }
      }
      if (s.routesWithStopsCreated.length) addLog(`Route stops created for: ${s.routesWithStopsCreated.join(', ')}.`);

      // ---------- 4. Trips + trip stops ----------
      setProgress({ step: 'Creating trips', done: 0, total: validTrips.length });
      for (let i = 0; i < validTrips.length; i++) {
        const t = validTrips[i]!;
        const rid = routeIds.get(t.route_name.trim().toLowerCase())!;
        const ins = await supabase
          .from('trips')
          .insert({ route_id: rid, bus_name: t.bus_name, bus_type: t.bus_type, operator: t.operator, direction: t.direction, days: t.days })
          .select('id')
          .single();
        if (ins.error) {
          s.failures.push(`Trip “${t.key}” (line ${t.firstLine}): ${errorMessage(ins.error)}`);
        } else {
          const tripId = (ins.data as { id: string }).id;
          const stops = t.stops.map((st, j) => ({
            trip_id: tripId,
            seq: j + 1,
            stop_id: resolved.get(stopKey(st.name, st.district))!,
            arr_min: st.time,
            dep_min: st.time,
          }));
          const ts = await supabase.from('trip_stops').insert(stops);
          if (ts.error) {
            s.failures.push(`Timings of trip “${t.key}” (line ${t.firstLine}): ${errorMessage(ts.error)} — trip removed.`);
            await supabase.from('trips').delete().eq('id', tripId);
          } else {
            s.tripsCreated++;
            s.tripStopsCreated += stops.length;
          }
        }
        setProgress({ step: 'Creating trips', done: i + 1, total: validTrips.length });
      }
      addLog(`Trips: ${s.tripsCreated} created with ${s.tripStopsCreated} stop timings.`);
      if (s.failures.length) toast.error(`Import finished with ${s.failures.length} problem(s)`);
      else toast.success(`Imported ${s.tripsCreated} trips`);
    } catch (err) {
      const m = errorMessage(err);
      s.failures.push(m);
      toast.error(`Import stopped: ${m}`);
    } finally {
      setSummary(s);
      setImporting(false);
      setProgress((p) => ({ ...p, step: 'Done' }));
    }
  };

  const pct = progress.total ? Math.round((progress.done / progress.total) * 100) : 0;

  return (
    <>
      <PageHeader
        title="Bulk CSV import"
        subtitle="Import many buses at once — one CSV row per stop of each trip, in travel order."
        actions={
          <button className="btn" onClick={() => downloadText('wb-bustime-import-template.csv', sampleCsv())}>
            ⤓ Download sample CSV
          </button>
        }
      />

      <div className="card">
        <h2 className="card-title">1. Choose file</h2>
        <p className="muted small">
          Columns: <code>{CSV_COLUMNS.join(',')}</code>. <code>time</code> is 24-hour HH:MM; times past midnight roll to the next day
          automatically. <code>days</code> like <code>0123456</code> (0 = Sunday) or blank for every day. <code>bus_type</code> one of
          ordinary, express, superfast, ac, govt, mini, night. <code>direction</code> up or down. Rows with the same <code>trip_key</code>{' '}
          form one trip.
        </p>
        <ul className="muted small bullets">
          <li>Stops are matched by name + district (case-insensitive); missing ones are created.</li>
          <li>Routes are matched by name; missing ones are created. If a route has no stops yet, its stop list and offsets are built from the first “up” trip in the file.</li>
          <li>Every row creates new trips — re-importing the same file will create duplicates.</li>
        </ul>
        <div className="row gap">
          <input ref={fileRef} type="file" accept=".csv,text/csv" onChange={(e) => void onFile(e)} disabled={importing} />
          {fileName && (
            <button className="btn btn-sm" onClick={reset} disabled={importing}>
              Clear
            </button>
          )}
        </div>
      </div>

      {parsed && (
        <div className="card">
          <h2 className="card-title">2. Preview & validate</h2>
          {parsed.headerError ? (
            <div className="alert alert-error">{parsed.headerError}</div>
          ) : (
            <>
              <div className="row gap wrap">
                <Badge tone="blue">{parsed.dataRows} rows</Badge>
                <Badge tone="green">{validTrips.length} valid trips</Badge>
                {invalidTrips.length > 0 && <Badge tone="red">{invalidTrips.length} trips with errors</Badge>}
                {parsed.rowErrors.length > 0 && <Badge tone="red">{parsed.rowErrors.length} row errors</Badge>}
                {parsed.warnings.length > 0 && <Badge tone="amber">{parsed.warnings.length} warnings</Badge>}
              </div>

              {parsed.rowErrors.length > 0 && (
                <div className="issue-list error">
                  <strong>Errors</strong>
                  <ul>
                    {parsed.rowErrors.slice(0, 200).map((e, i) => (
                      <li key={i}>
                        <span className="mono">Line {e.line}</span> — {e.message}
                      </li>
                    ))}
                    {parsed.rowErrors.length > 200 && <li>…and {parsed.rowErrors.length - 200} more</li>}
                  </ul>
                </div>
              )}
              {parsed.warnings.length > 0 && (
                <div className="issue-list warn">
                  <strong>Warnings</strong>
                  <ul>
                    {parsed.warnings.slice(0, 100).map((e, i) => (
                      <li key={i}>
                        <span className="mono">Line {e.line}</span> — {e.message}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {parsed.trips.length === 0 ? (
                <Empty title="No trips found in the file" />
              ) : (
                <div className="table-wrap">
                  <table className="table compact">
                    <thead>
                      <tr>
                        <th>Trip</th>
                        <th>Route</th>
                        <th>Bus</th>
                        <th>Dir</th>
                        <th>Days</th>
                        <th>Stops</th>
                        <th>Departs → Arrives</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {parsed.trips.map((t) => {
                        const f = t.stops[0];
                        const l = t.stops[t.stops.length - 1];
                        const open = expanded === t.key;
                        return (
                          <Fragment key={t.key}>
                            <tr className="clickable" onClick={() => setExpanded(open ? null : t.key)}>
                              <td className="mono">
                                {open ? '▾' : '▸'} {t.key}
                              </td>
                              <td>{t.route_name}</td>
                              <td>
                                {t.bus_name ?? <span className="muted">—</span>} <span className="muted small">{t.bus_type}</span>
                              </td>
                              <td>{t.direction}</td>
                              <td className="small">{daysLabel(t.days)}</td>
                              <td>{t.stops.length}</td>
                              <td className="nowrap">
                                {f && l ? (
                                  <>
                                    {formatTimeLabel(f.time)} → {formatTimeLabel(l.time)}
                                  </>
                                ) : (
                                  '—'
                                )}
                              </td>
                              <td>{t.errors.length ? <Badge tone="red">Error</Badge> : <Badge tone="green">OK</Badge>}</td>
                            </tr>
                            {open && (
                              <tr className="detail-row">
                                <td colSpan={8}>
                                  {t.errors.length > 0 && (
                                    <ul className="text-error small">
                                      {t.errors.map((e, i) => (
                                        <li key={i}>{e}</li>
                                      ))}
                                    </ul>
                                  )}
                                  <ol className="stop-chain">
                                    {t.stops.map((st) => (
                                      <li key={st.line}>
                                        <span className="mono">{formatTimeLabel(st.time)}</span> {st.name}
                                        {st.district && <span className="muted"> · {st.district}</span>}
                                      </li>
                                    ))}
                                  </ol>
                                </td>
                              </tr>
                            )}
                          </Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {parsed && !parsed.headerError && (
        <div className="card">
          <h2 className="card-title">3. Import</h2>
          <div className="row gap">
            <button className="btn btn-primary" disabled={importing || validTrips.length === 0} onClick={() => void runImport()}>
              {importing && <Spinner small />} Import {validTrips.length} trip(s)
            </button>
            {importing && (
              <span className="muted">
                {progress.step} {progress.total > 1 ? `${progress.done}/${progress.total}` : ''}
              </span>
            )}
          </div>
          {(importing || summary) && (
            <div className="progress">
              <div className="progress-bar" style={{ width: `${summary ? 100 : pct}%` }} />
            </div>
          )}
          {log.length > 0 && (
            <ul className="log">
              {log.map((l, i) => (
                <li key={i}>{l}</li>
              ))}
            </ul>
          )}
          {summary && (
            <div className={`alert ${summary.failures.length ? 'alert-warn' : 'alert-success'}`}>
              <div>
                <strong>Import {summary.failures.length ? 'finished with problems' : 'complete'}.</strong> {summary.tripsCreated} trips,{' '}
                {summary.tripStopsCreated} stop timings, {summary.stopsCreated} new stops, {summary.routesCreated} new routes,{' '}
                {summary.routeStopsCreated} route stops.
                {summary.failures.length > 0 && (
                  <ul className="small">
                    {summary.failures.map((f, i) => (
                      <li key={i}>{f}</li>
                    ))}
                  </ul>
                )}
                <div className="row gap" style={{ marginTop: 8 }}>
                  <Link to="/routes" className="btn btn-sm">
                    View routes
                  </Link>
                  <Link to="/trips" className="btn btn-sm">
                    View trips
                  </Link>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );
}
