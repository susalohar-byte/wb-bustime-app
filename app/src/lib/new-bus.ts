/** A bus suggested by a user. It travels to the admin as a "missing_bus" feedback message in this text format. */
export interface NewBusStop {
  name: string;
  /** "HH:MM" 24-hour, or '' when the user does not know it */
  time: string;
}
export interface NewBus {
  busName: string;
  /** registration number, or '' */
  busNumber: string;
  /** the bus's own contact number (shown to passengers), or '' */
  busPhone: string;
  busType: string;
  /** weekday numbers 0 (Sunday) – 6; all seven = every day */
  days: number[];
  /** 'owner' = bus owner / staff, 'passenger' */
  by: 'owner' | 'passenger';
  stops: NewBusStop[];
  note: string;
}

export const NEW_BUS_MARK = '#NEWBUS v1';

/** Human-readable and machine-readable at once (the admin panel turns it back into a form). */
export function formatNewBus(b: NewBus): string {
  return [
    NEW_BUS_MARK,
    `Bus: ${b.busName.trim()}`,
    ...(b.busNumber.trim() ? [`Number: ${b.busNumber.trim().toUpperCase()}`] : []),
    ...(b.busPhone.trim() ? [`Phone: ${b.busPhone.trim()}`] : []),
    `Type: ${b.busType}`,
    `Days: ${b.days.length === 7 ? 'all' : b.days.join('')}`,
    `By: ${b.by}`,
    'Stops:',
    ...b.stops.map((s) => `${s.name.trim().replace(/\|/g, '/')} | ${s.time || '--:--'}`),
    ...(b.note.trim() ? [`Note: ${b.note.trim().replace(/\n+/g, ' ')}`] : []),
  ].join('\n');
}

/** "6:30" / "0630" / "6.30" + AM/PM  ->  "06:30" / "18:30"; null when it is not a time. */
export function to24h(raw: string, pm: boolean): string | null {
  const s = raw.trim();
  if (!s) return '';
  let h: number;
  let m: number;
  const a = /^(\d{1,2})[:.\s](\d{2})$/.exec(s);
  if (a) {
    h = Number(a[1]);
    m = Number(a[2]);
  } else if (/^\d{3,4}$/.test(s)) {
    h = Number(s.slice(0, -2));
    m = Number(s.slice(-2));
  } else if (/^\d{1,2}$/.test(s)) {
    h = Number(s);
    m = 0;
  } else return null;
  if (m > 59 || h > 23) return null;
  // 13–23 is already 24-hour; 1–12 follows the AM/PM switch
  if (h <= 12) h = (h % 12) + (pm ? 12 : 0);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
