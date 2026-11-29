/** Times are stored as integer minutes after midnight; >= 1440 means next day. */

const pad = (n: number) => String(n).padStart(2, '0');

/** 485 -> "08:05", 1500 -> "01:00" (day wrap is NOT shown; see formatTimeLabel). */
export function minToHHMM(min: number | null | undefined): string {
  if (min === null || min === undefined || Number.isNaN(min)) return '';
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
}

/** Number of days after the start day (0 for same day). */
export function dayOffset(min: number | null | undefined): number {
  if (min === null || min === undefined) return 0;
  return Math.floor(min / 1440);
}

/** "08:05", or "01:00 (+1d)" for next-day times. */
export function formatTimeLabel(min: number | null | undefined): string {
  if (min === null || min === undefined) return '—';
  const d = dayOffset(min);
  return d > 0 ? `${minToHHMM(min)} (+${d}d)` : minToHHMM(min);
}

/** 12-hour friendly label: "8:05 AM". */
export function formatTime12(min: number | null | undefined): string {
  if (min === null || min === undefined) return '—';
  const m = ((min % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60);
  const ap = h < 12 ? 'AM' : 'PM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  const d = dayOffset(min);
  return `${h12}:${pad(m % 60)} ${ap}${d > 0 ? ` (+${d}d)` : ''}`;
}

/**
 * Parse "HH:MM" (24h). Accepts "H:MM", "HHMM", "HH.MM" and hours up to 47
 * (so "25:10" = 1:10 next day). Returns null when invalid or empty.
 */
export function parseHHMM(input: string): number | null {
  const s = input.trim();
  if (!s) return null;
  let h: number;
  let m: number;
  const match = /^(\d{1,2})[:.](\d{2})$/.exec(s);
  if (match) {
    h = Number(match[1]);
    m = Number(match[2]);
  } else if (/^\d{3,4}$/.test(s)) {
    h = Number(s.slice(0, s.length - 2));
    m = Number(s.slice(-2));
  } else {
    return null;
  }
  if (h > 47 || m > 59) return null;
  return h * 60 + m;
}

/**
 * Make a sequence of times non-decreasing by adding whole days whenever a
 * value is earlier than the previous one (overnight buses).
 * Nulls are preserved and do not affect the running value.
 */
export function rollOver(values: (number | null)[]): (number | null)[] {
  let prev = -1;
  return values.map((v) => {
    if (v === null) return null;
    let x = v;
    while (x < prev) x += 1440;
    prev = x;
    return x;
  });
}

export function formatDuration(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h === 0) return `${m}m`;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

/**
 * After rollOver(), returns the index of the first value that is more than
 * `maxGap` minutes after the previous non-null value (usually a typo where a
 * time goes backwards and got pushed to the next day), or -1.
 */
export function findSuspiciousGap(rolled: (number | null)[], maxGap = 720): number {
  let prev: number | null = null;
  for (let i = 0; i < rolled.length; i++) {
    const v = rolled[i];
    if (v === null || v === undefined) continue;
    if (prev !== null && v - prev > maxGap) return i;
    prev = v;
  }
  return -1;
}
