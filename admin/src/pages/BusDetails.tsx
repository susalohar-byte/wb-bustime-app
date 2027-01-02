import { useState, type ChangeEvent } from 'react';
import { api } from '../lib/api';
import { downloadText, parseCsv, toCsvField } from '../lib/csv';
import { errorMessage } from '../lib/errors';
import { PageHeader, Spinner } from '../components/States';
import { useToast } from '../components/Toast';

interface SheetRow {
  bus_name: string;
  trips: number;
  operator: string | null;
  routes: string | null;
  bus_number: string | null;
  contact_phone: string | null;
  fare: number | null;
}
interface Parsed {
  rows: { bus_name: string; bus_number: string | null; contact_phone: string | null; fare: number | null }[];
  skipped: number;
  errors: string[];
}
const COLS = ['bus_name', 'operator', 'routes', 'trips', 'bus_number', 'contact_phone', 'fare'];

/**
 * Vehicle numbers and contact phones for many buses at once: download the list of buses, fill the
 * two columns in Excel, upload it back. Each line updates every trip of that bus; empty cells change nothing.
 */
export function BusDetailsPage() {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [parsed, setParsed] = useState<Parsed | null>(null);
  const [fileName, setFileName] = useState('');
  const [done, setDone] = useState<{ buses_updated: number; trips_updated: number; unmatched: string[] } | null>(null);

  const download = async () => {
    setBusy(true);
    try {
      const list = await api.get<SheetRow[]>('/api/admin/bus-sheet');
      const lines = [COLS.join(',')].concat(
        list.map((r) => [r.bus_name, r.operator ?? '', r.routes ?? '', String(r.trips), r.bus_number ?? '', r.contact_phone ?? '', r.fare == null ? '' : String(r.fare)].map(toCsvField).join(',')),
      );
      downloadText('bus-asche-bus-list.csv', '\uFEFF' + lines.join('\r\n') + '\r\n');
      toast.success(`${list.length} buses in the file`);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    setDone(null);
    setFileName(f.name);
    const table = parseCsv(await f.text());
    const head = (table[0] ?? []).map((h) => h.trim().toLowerCase().replace(/\s+/g, '_'));
    const at = (name: string) => head.indexOf(name);
    const out: Parsed = { rows: [], skipped: 0, errors: [] };
    if (at('bus_name') < 0) out.errors.push('The file needs a bus_name column (download the list first and fill that file).');
    else
      table.slice(1).forEach((r, i) => {
        const get = (name: string) => (at(name) < 0 ? '' : (r[at(name)] ?? '').trim());
        const bus_name = get('bus_name');
        if (!bus_name) return;
        const bus_number = get('bus_number').toUpperCase();
        // Excel likes to drop a leading + or add ".0": keep digits, spaces and one leading +
        const contact_phone = get('contact_phone').replace(/\.0$/, '').replace(/[^\d+ ]/g, '');
        const fareRaw = get('fare').replace(/[₹,\s]/g, '');
        const fare = fareRaw === '' ? null : Number(fareRaw);
        if (!bus_number && !contact_phone && fare === null) return void out.skipped++;
        if (contact_phone && !/^\+?[\d ]{8,15}$/.test(contact_phone)) return void out.errors.push(`Line ${i + 2}: “${get('contact_phone')}” is not a phone number`);
        if (fare !== null && !(fare >= 0)) return void out.errors.push(`Line ${i + 2}: fare “${fareRaw}” is not a number`);
        out.rows.push({ bus_name, bus_number: bus_number || null, contact_phone: contact_phone || null, fare });
      });
    setParsed(out);
  };

  const apply = async () => {
    if (!parsed || parsed.rows.length === 0) return;
    setBusy(true);
    try {
      const res = await api.post<{ buses_updated: number; trips_updated: number; unmatched: string[] }>('/api/admin/bus-details', { rows: parsed.rows });
      setDone(res);
      setParsed(null);
      toast.success(`${res.buses_updated} buses updated`);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader title="Vehicle numbers & phones" subtitle="অনেক বাসের গাড়ির নম্বর আর যোগাযোগের নম্বর একসাথে বসান" />
      <div className="card">
        <div className="qa-title">
          <b>1</b> Download the bus list
        </div>
        <p className="qa-help">সব বাসের নাম দিয়ে একটা ফাইল নামবে। Excel বা Google Sheets-এ খুলুন।</p>
        <button className="btn btn-primary" disabled={busy} onClick={() => void download()}>
          {busy && <Spinner small />} ⤓ Download bus list (CSV)
        </button>
      </div>
      <div className="card">
        <div className="qa-title">
          <b>2</b> Fill in two columns
        </div>
        <p className="qa-help">
          <code>bus_number</code> = গাড়ির নম্বর (যেমন WB67A1234), <code>contact_phone</code> = বাসের মোবাইল নম্বর। <code>fare</code> ঐচ্ছিক। যেটা জানা নেই
          সেটা ফাঁকা রাখুন — ফাঁকা ঘরে কিছু বদলায় না। অন্য কলামে হাত দেবেন না। একই নামের বাসের সব ট্রিপে নম্বরটা বসবে।
        </p>
      </div>
      <div className="card">
        <div className="qa-title">
          <b>3</b> Upload the filled file
        </div>
        <input type="file" accept=".csv,text/csv" onChange={(e) => void onFile(e)} />
        {parsed && (
          <div style={{ marginTop: 14 }}>
            <p>
              <strong>{fileName}</strong>: {parsed.rows.length} bus(es) with a number or phone to set
              {parsed.skipped ? `, ${parsed.skipped} left empty` : ''}.
            </p>
            {parsed.errors.length > 0 && (
              <div className="issue-list error">
                <strong>{parsed.errors.length} line(s) have a problem and will be skipped:</strong>
                <ul>
                  {parsed.errors.slice(0, 50).map((m) => (
                    <li key={m}>{m}</li>
                  ))}
                </ul>
              </div>
            )}
            <button className="btn btn-primary btn-lg" disabled={busy || parsed.rows.length === 0} onClick={() => void apply()}>
              {busy && <Spinner small />} Save {parsed.rows.length} bus(es)
            </button>
          </div>
        )}
        {done && (
          <div className="alert alert-success" style={{ display: 'block', marginTop: 14 }}>
            <strong>Saved.</strong> {done.buses_updated} buses ({done.trips_updated} trips) updated. অ্যাপে এখনই দেখাবে।
            {done.unmatched.length > 0 && (
              <div className="small" style={{ marginTop: 6 }}>
                এই নামগুলো ডেটাবেসে পাওয়া যায়নি (বানান মিলিয়ে দেখুন): {done.unmatched.slice(0, 40).join(', ')}
              </div>
            )}
          </div>
        )}
      </div>
    </>
  );
}
