export const DAY = 1440;

export function nowMinutes(d: Date = new Date()): number {
  return d.getHours() * 60 + d.getMinutes();
}

export function fmtTime(min: number | null | undefined, use24 = false): string {
  if (min == null) return '--:--';
  const m = ((min % DAY) + DAY) % DAY;
  const h = Math.floor(m / 60);
  const mm = String(m % 60).padStart(2, '0');
  if (use24) return `${String(h).padStart(2, '0')}:${mm}`;
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${mm} ${h < 12 ? 'AM' : 'PM'}`;
}

export function fmtDuration(mins: number): string {
  const m = Math.max(0, Math.round(mins));
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (h === 0) return `${r}m`;
  return r === 0 ? `${h}h` : `${h}h ${r}m`;
}

/** Minutes from "now" until `min` today (negative = already gone). */
export function minutesUntil(min: number, now = nowMinutes()): number {
  return (min % DAY) - now;
}

export function runsOn(days: number[] | null | undefined, weekday: number): boolean {
  if (!days || days.length === 0 || days.length === 7) return true;
  return days.includes(weekday);
}

export function todayWeekday(): number {
  return new Date().getDay();
}
