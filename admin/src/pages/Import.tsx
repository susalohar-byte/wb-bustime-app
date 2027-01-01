import { Fragment, useRef, useState, type ChangeEvent } from 'react';
import { Link } from 'react-router-dom';
import { api, qs } from '../lib/api';
import { errorMessage } from '../lib/errors';
import { downloadText } from '../lib/csv';
import { CSV_COLUMNS, parseImportCsv, sampleCsv, type ParseResult, type ParsedTrip } from '../lib/importCsv';
import { formatTimeLabel } from '../lib/time';
import { daysLabel } from '../lib/util';
import type { ImportResult, ImportRow, Stop } from '../lib/types';
import { Badge, Empty, PageHeader, Spinner } from '../components/States';
import { useConfirm } from '../components/Confirm';
import { useToast } from '../components/Toast';

interface Summary {
  ok: boolean;
  result: ImportResult | null;
  error: string | null;
}

/** All existing stops (to match district-less CSV stops by name, like before). */
async function fetchAllStops(): Promise<Stop[]> {
  const out: Stop[] = [];
  for (let page = 1; ; page++) {
    const res = await api.get<{ rows: Stop[]; total: number }>(`/api/admin/stops${qs({ page, limit: 5000 })}`);
    out.push(...res.rows);
    if (res.rows.length < 5000 || out.length >= res.total) break;
  }
  return out;
}

/**
 * Build the rows for POST /api/admin/import. "Up" trips are sent first so that, for a route without stops,
 * the server builds its stop list from the first "up" trip in the file (it uses the first trip it sees).
 */
function buildRows(trips: ParsedTrip[], existing: Stop[]): ImportRow[] {
  const byName = new Map<string, Stop[]>();
  for (const st of existing) {
    const n = st.name.trim().toLowerCase();
    byName.set(n, [...(byName.get(n) ?? []), st]);
  }
  const ordered = [...trips.filter((t) => t.direction === 'up'), ...trips.filter((t) => t.direction !== 'up')];
  const rows: ImportRow[] = [];
  for (const t of ordered)
    for (const st of t.stops) {
      let district = st.district;
      if (!district) {
        // No district in the CSV: reuse the existing stop if exactly one has that name.
        const same = byName.get(st.name.trim().toLowerCase()) ?? [];
        if (same.length === 1) district = same[0]!.district;
      }
      rows.push({
        trip_key: t.key,
        route_name: t.route_name,
        bus_name: t.bus_name,
        bus_type: t.bus_type,
        operator: t.operator,
        direction: t.direction,
        days: t.days,
        stop_name: st.name,
        stop_name_bn: st.name_bn,
        district,
        pincode: st.pincode,
        time_min: st.time,
        dep_min: st.leave,
        bus_number: t.bus_number,
        fare: t.fare,
        contact_phone: t.contact_phone,
      });
    }
  return rows;
}

export function ImportPage() {
  const toast = useToast();
  const confirm = useConfirm();
  const fileRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [parsed, setParsed] = useState<ParseResult | null>(null);
  const [importing, setImporting] = useState(false);
  const [step, setStep] = useState('');
  const [summary, setSummary] = useState<Summary | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);

  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setSummary(null);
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
    if (fileRef.current) fileRef.current.value = '';
  };

  const validTrips = parsed?.trips.filter((t) => t.errors.length === 0) ?? [];
  const invalidTrips = parsed?.trips.filter((t) => t.errors.length > 0) ?? [];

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
    try {
      setStep('Matching stops');
      const existing = await fetchAllStops();
      const rows = buildRows(validTrips, existing);
      setStep(`Importing ${rows.length} rows`);
      // One request, one transaction on the server: either everything is imported or nothing is.
      const result = await api.post<ImportResult>('/api/admin/import', { rows });
      setSummary({ ok: true, result, error: null });
      toast.success(`Imported ${result.trips_created} trips`);
    } catch (err) {
      const m = errorMessage(err);
      setSummary({ ok: false, result: null, error: m });
      toast.error(`Import failed — nothing was changed: ${m}`);
    } finally {
      setImporting(false);
      setStep('');
    }
  };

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
          <li>Stops are matched by name + district (and PIN code when you give one); missing ones are created. Two places with the same name need a district or <code>pincode</code>.</li>
          <li>Routes are matched by name; missing ones are created. If a route has no stops yet, its stop list and offsets are built from the first “up” trip in the file.</li>
          <li>Every row creates new trips — re-importing the same file will create duplicates.</li>
          <li>The import is all-or-nothing: it runs as one transaction, so if anything fails, nothing is changed and you can fix the file and retry.</li>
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
            {importing && <span className="muted">{step}…</span>}
          </div>
          {importing && (
            <div className="progress">
              <div className="progress-bar" style={{ width: '100%' }} />
            </div>
          )}
          {summary && summary.ok && summary.result && (
            <div className="alert alert-success">
              <div>
                <strong>Import complete.</strong> {summary.result.trips_created} trips, {summary.result.trip_stops_created} stop timings,{' '}
                {summary.result.stops_created} new stops, {summary.result.routes_created} new routes,{' '}
                {summary.result.route_stop_lists_created} route stop list(s) built.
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
          {summary && !summary.ok && (
            <div className="alert alert-error">
              <div>
                <strong>Import failed — nothing was imported.</strong> {summary.error}
                <div className="small">The import runs as a single transaction, so the database is unchanged. Fix the problem and try again.</div>
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );
}
