import { stopArea } from './geo';
import type { Stop } from './types';

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

/** Ranks stops: exact/prefix matches first, then substring matches (English, Bengali, district or PIN code). */
export function filterStops(stops: Stop[], query: string, limit = 200): Stop[] {
  const q = norm(query);
  if (!q) return stops.slice(0, limit);
  const scored: { s: Stop; score: number }[] = [];
  for (const s of stops) {
    const en = norm(s.name);
    const bn = s.name_bn ? norm(s.name_bn) : '';
    const d = s.district ? norm(s.district) : '';
    let score = -1;
    if (en === q || bn === q) score = 100;
    else if (en.startsWith(q) || bn.startsWith(q)) score = 80;
    else if (en.split(' ').some((w) => w.startsWith(q))) score = 60;
    else if (en.includes(q) || bn.includes(q)) score = 40;
    else if (d.startsWith(q)) score = 20;
    else if (/^\d{3,6}$/.test(q) && (stopArea(s).pincode ?? '').startsWith(q)) score = 30;
    else if (q.length >= 3 && norm(stopArea(s).block ?? '').startsWith(q)) score = 15;
    if (score >= 0) scored.push({ s, score: score + (s.is_popular ? 5 : 0) });
  }
  scored.sort((a, b) => b.score - a.score || a.s.name.localeCompare(b.s.name));
  return scored.slice(0, limit).map((x) => x.s);
}

const normBus = (s: string | null | undefined) => (s ?? '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** Rank buses by name / number / operator match. */
export function filterBuses<T extends { bus_name: string | null; bus_number: string | null; operator: string | null; first_min: number | null }>(
  buses: T[],
  query: string,
  limit = 150,
): T[] {
  const term = normBus(query);
  if (!term) return [];
  const scored: { b: T; score: number }[] = [];
  for (const b of buses) {
    const name = normBus(b.bus_name);
    const hay = `${name} ${normBus(b.bus_number)} ${normBus(b.operator)}`;
    let score = -1;
    if (name === term) score = 100;
    else if (name.startsWith(term)) score = 80;
    else if (name.split(' ').some((w) => w.startsWith(term))) score = 60;
    else if (hay.includes(term)) score = 40;
    if (score >= 0) scored.push({ b, score });
  }
  scored.sort((x, y) => y.score - x.score || (x.b.first_min ?? 9999) - (y.b.first_min ?? 9999));
  return scored.slice(0, limit).map((x) => x.b);
}
