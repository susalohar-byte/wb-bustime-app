import { useEffect, useState } from 'react';

export function useDebounced<T>(value: T, ms = 300): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

/** '' -> null, trimmed otherwise. */
export function nn(s: string | null | undefined): string | null {
  const t = (s ?? '').trim();
  return t === '' ? null : t;
}

/** '' -> null, number otherwise (NaN -> null). */
export function numOrNull(s: string | number | null | undefined): number | null {
  if (s === null || s === undefined) return null;
  if (typeof s === 'number') return Number.isFinite(s) ? s : null;
  const t = s.trim();
  if (t === '') return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

export function daysLabel(days: number[] | null | undefined): string {
  const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  if (!days || days.length === 0) return 'No days';
  const set = Array.from(new Set(days)).sort((a, b) => a - b);
  if (set.length === 7) return 'Daily';
  if (set.length === 6 && !set.includes(0)) return 'Mon–Sat';
  if (set.length === 5 && set.join('') === '12345') return 'Mon–Fri';
  if (set.length === 2 && set.join('') === '06') return 'Weekends';
  return set.map((d) => names[d] ?? '?').join(', ');
}
