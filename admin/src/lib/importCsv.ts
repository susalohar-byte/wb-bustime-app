import { parseCsv, toCsvField } from './csv';
import { findSuspiciousGap, parseHHMM, rollOver } from './time';
import { BUS_TYPES, type BusType, type Direction } from './types';

export const CSV_COLUMNS = [
  'trip_key',
  'route_name',
  'bus_name',
  'bus_type',
  'operator',
  'direction',
  'days',
  'stop_name',
  'stop_name_bn',
  'district',
  'pincode',
  'time',
  'leave_time',
  'bus_number',
  'fare',
  'contact_phone',
] as const;
const REQUIRED = ['trip_key', 'route_name', 'stop_name', 'time'] as const;

export interface ParsedStop {
  line: number;
  name: string;
  name_bn: string | null;
  district: string | null;
  pincode: string | null;
  /** minutes, rolled over midnight within the trip */
  /** null = time not published for this stop */
  time: number | null;
  /** when it leaves again (only when the bus halts here) */
  leave: number | null;
}

export interface ParsedTrip {
  key: string;
  route_name: string;
  bus_name: string | null;
  bus_type: BusType;
  operator: string | null;
  bus_number: string | null;
  fare: number | null;
  contact_phone: string | null;
  direction: Direction;
  days: number[];
  stops: ParsedStop[];
  firstLine: number;
  errors: string[];
}

export interface RowError {
  line: number;
  message: string;
}

export interface ParseResult {
  headerError: string | null;
  dataRows: number;
  trips: ParsedTrip[];
  rowErrors: RowError[];
  warnings: RowError[];
}

export function parseDays(raw: string): number[] | null {
  const s = raw.trim().toLowerCase();
  if (s === '' || s === 'all' || s === 'daily') return [0, 1, 2, 3, 4, 5, 6];
  const cleaned = s.replace(/[\s,;|/]/g, '');
  if (!/^[0-6]+$/.test(cleaned)) return null;
  return Array.from(new Set(cleaned.split('').map(Number))).sort((a, b) => a - b);
}

export function stopKey(name: string, district: string | null): string {
  return `${name.trim().toLowerCase()}|${(district ?? '').trim().toLowerCase()}`;
}

const clean = (v: string | undefined) => (v ?? '').trim();
const orNull = (v: string) => (v === '' ? null : v);

export function parseImportCsv(text: string): ParseResult {
  const result: ParseResult = { headerError: null, dataRows: 0, trips: [], rowErrors: [], warnings: [] };
  const rows = parseCsv(text);
  if (rows.length === 0) {
    result.headerError = 'The file is empty.';
    return result;
  }
  const header = rows[0]!.map((h) => h.trim().toLowerCase().replace(/\s+/g, '_'));
  const idx: Record<string, number> = {};
  header.forEach((h, i) => {
    if (h && idx[h] === undefined) idx[h] = i;
  });
  const missing = REQUIRED.filter((c) => idx[c] === undefined);
  if (missing.length) {
    result.headerError = `Missing required column(s): ${missing.join(', ')}. Expected header: ${CSV_COLUMNS.join(',')}`;
    return result;
  }
  const get = (r: string[], col: string) => (idx[col] === undefined ? '' : clean(r[idx[col]!]));

  const byKey = new Map<string, ParsedTrip>();
  const rawTimes = new Map<string, (number | null)[]>();

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i]!;
    const line = i + 1;
    result.dataRows++;
    const rowErrs: string[] = [];
    const key = get(r, 'trip_key');
    const routeName = get(r, 'route_name');
    const stopName = get(r, 'stop_name');
    const timeRaw = get(r, 'time');
    const busTypeRaw = get(r, 'bus_type').toLowerCase();
    const dirRaw = get(r, 'direction').toLowerCase();
    const daysRaw = get(r, 'days');

    if (!key) rowErrs.push('trip_key is empty');
    if (!stopName) rowErrs.push('stop_name is empty');
    const t = parseHHMM(timeRaw);
    // a blank time means "not published" for that stop (allowed)
    if (timeRaw && t === null) rowErrs.push(`time “${timeRaw}” is not HH:MM`);
    const leaveRaw = get(r, 'leave_time');
    const leave = parseHHMM(leaveRaw);
    if (leaveRaw && leave === null) rowErrs.push(`leave_time “${leaveRaw}” is not HH:MM`);
    if (leaveRaw && !timeRaw) rowErrs.push('leave_time needs a time too');
    const fareRaw = get(r, 'fare').replace(/[₹,\s]/g, '');
    const fare = fareRaw === '' ? null : Number(fareRaw);
    if (fare !== null && !(fare >= 0)) rowErrs.push(`fare “${fareRaw}” is not a number`);
    if (busTypeRaw && !(BUS_TYPES as readonly string[]).includes(busTypeRaw))
      rowErrs.push(`bus_type “${busTypeRaw}” must be one of ${BUS_TYPES.join(', ')}`);
    let dir: Direction = 'up';
    if (dirRaw === 'down' || dirRaw === 'dn' || dirRaw === 'reverse') dir = 'down';
    else if (dirRaw && dirRaw !== 'up') rowErrs.push(`direction “${dirRaw}” must be up or down`);
    const days = parseDays(daysRaw);
    if (days === null) rowErrs.push(`days “${daysRaw}” must be digits 0-6 (0 = Sunday), e.g. 0123456`);

    let trip = key ? byKey.get(key) : undefined;
    if (key && !trip) {
      if (!routeName) rowErrs.push('route_name is empty');
      trip = {
        key,
        route_name: routeName,
        bus_name: orNull(get(r, 'bus_name')),
        bus_type: (busTypeRaw || 'ordinary') as BusType,
        operator: orNull(get(r, 'operator')),
        bus_number: orNull(get(r, 'bus_number')),
        fare: fare !== null && fare >= 0 ? fare : null,
        contact_phone: orNull(get(r, 'contact_phone')),
        direction: dir,
        days: days ?? [0, 1, 2, 3, 4, 5, 6],
        stops: [],
        firstLine: line,
        errors: [],
      };
      byKey.set(key, trip);
      rawTimes.set(key, []);
      result.trips.push(trip);
    } else if (trip) {
      if (routeName && routeName.toLowerCase() !== trip.route_name.toLowerCase())
        rowErrs.push(`route_name “${routeName}” differs from earlier rows of trip “${key}” (“${trip.route_name}”)`);
      if (dirRaw && dir !== trip.direction) result.warnings.push({ line, message: `direction differs from first row of trip “${key}”; using “${trip.direction}”` });
    }

    if (rowErrs.length) {
      rowErrs.forEach((m) => result.rowErrors.push({ line, message: m }));
      if (trip) trip.errors.push(`line ${line}: ${rowErrs.join('; ')}`);
      continue;
    }
    if (trip) {
      const district = orNull(get(r, 'district'));
      if (trip.stops.some((s) => stopKey(s.name, s.district) === stopKey(stopName, district))) {
        const m = `stop “${stopName}” appears twice in trip “${key}”`;
        result.rowErrors.push({ line, message: m });
        trip.errors.push(`line ${line}: ${m}`);
        continue;
      }
      const pinRaw = get(r, 'pincode').replace(/\s/g, '');
      if (pinRaw && !/^\d{6}$/.test(pinRaw)) result.warnings.push({ line, message: `pincode “${pinRaw}” is not 6 digits — ignored` });
      trip.stops.push({ line, name: stopName, name_bn: orNull(get(r, 'stop_name_bn')), district, pincode: /^\d{6}$/.test(pinRaw) ? pinRaw : null, time: t, leave });
      rawTimes.get(key)!.push(t);
    }
  }

  for (const trip of result.trips) {
    const rolled = rollOver(rawTimes.get(trip.key) ?? []);
    trip.stops.forEach((s, i) => {
      s.time = rolled[i] ?? s.time;
      // a halt: keep the leaving time on the same (or next) day as the arrival
      if (s.leave !== null && s.time !== null) while (s.leave < s.time) s.leave += 1440;
    });
    for (const s of trip.stops)
      if (s.leave !== null && s.time !== null && s.leave - s.time > 180)
        result.warnings.push({ line: s.line, message: `the bus halts more than 3 hours at “${s.name}” — check time and leave_time` });
    const gap = findSuspiciousGap(rolled);
    if (gap >= 0 && trip.errors.length === 0) {
      const st = trip.stops[gap]!;
      const m = `time at “${st.name}” is more than 12 hours after the previous stop — rows must be in travel order (is it earlier than the stop before?)`;
      trip.errors.push(`line ${st.line}: ${m}`);
      result.rowErrors.push({ line: st.line, message: m });
    }
    if (trip.stops.length < 2 && trip.errors.length === 0) {
      const m = `trip “${trip.key}” has fewer than 2 valid stops`;
      trip.errors.push(m);
      result.rowErrors.push({ line: trip.firstLine, message: m });
    }
    const timed = trip.stops.filter((s) => s.time != null);
    if (timed.length === 0 && trip.errors.length === 0) result.warnings.push({ line: trip.firstLine, message: `trip “${trip.key}” has no times at all` });
    const span = timed.length ? timed[timed.length - 1]!.time! - timed[0]!.time! : 0;
    if (span > 24 * 60) result.warnings.push({ line: trip.firstLine, message: `trip “${trip.key}” spans more than 24 hours — check the times/order` });
  }
  result.rowErrors.sort((a, b) => a.line - b.line);
  return result;
}

export function sampleCsv(): string {
  const rows: string[][] = [
    [...CSV_COLUMNS],
    ['T1', 'Bankura – Medinipur', 'Maa Tara', 'ordinary', 'Private', 'up', '0123456', 'Bankura', 'বাঁকুড়া', 'Bankura', '', '05:30', '', 'WB67A0000', '90', ''],
    ['T1', 'Bankura – Medinipur', 'Maa Tara', 'ordinary', 'Private', 'up', '0123456', 'Taldangra', 'তালডাংরা', 'Bankura', '', '06:15', '06:20', 'WB67A0000', '90', ''],
    ['T1', 'Bankura – Medinipur', 'Maa Tara', 'ordinary', 'Private', 'up', '0123456', 'Sarenga', 'সারেঙ্গা', 'Bankura', '', '07:10', '', 'WB67A0000', '90', ''],
    ['T1', 'Bankura – Medinipur', 'Maa Tara', 'ordinary', 'Private', 'up', '0123456', 'Medinipur', 'মেদিনীপুর', 'Paschim Medinipur', '', '08:40', '', 'WB67A0000', '90', ''],
    ['T2', 'Bankura – Medinipur', 'SBSTC', 'govt', 'SBSTC', 'down', '123456', 'Medinipur', 'মেদিনীপুর', 'Paschim Medinipur', '', '10:30', '', '', '', ''],
    ['T2', 'Bankura – Medinipur', 'SBSTC', 'govt', 'SBSTC', 'down', '123456', 'Sarenga', 'সারেঙ্গা', 'Bankura', '', '11:55', '', '', '', ''],
    ['T2', 'Bankura – Medinipur', 'SBSTC', 'govt', 'SBSTC', 'down', '123456', 'Taldangra', 'তালডাংরা', 'Bankura', '', '12:50', '', '', '', ''],
    ['T2', 'Bankura – Medinipur', 'SBSTC', 'govt', 'SBSTC', 'down', '123456', 'Bankura', 'বাঁকুড়া', 'Bankura', '', '13:35', '', '', '', ''],
    ['N1', 'Kolkata – Digha', 'Night Rider', 'night', '', 'up', '', 'Kolkata (Esplanade)', 'কলকাতা (ধর্মতলা)', 'Kolkata', '', '22:30', '', '', '', ''],
    ['N1', 'Kolkata – Digha', 'Night Rider', 'night', '', 'up', '', 'Kolaghat', 'কোলাঘাট', 'Purba Medinipur', '', '23:55', '', '', '', ''],
    ['N1', 'Kolkata – Digha', 'Night Rider', 'night', '', 'up', '', 'Contai', 'কাঁথি', 'Purba Medinipur', '', '01:40', '', '', '', ''],
    ['N1', 'Kolkata – Digha', 'Night Rider', 'night', '', 'up', '', 'Digha', 'দীঘা', 'Purba Medinipur', '', '02:30', '', '', '', ''],
  ];
  return '﻿' + rows.map((r) => r.map(toCsvField).join(',')).join('\r\n') + '\r\n';
}
