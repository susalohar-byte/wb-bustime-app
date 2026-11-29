import type { Stop } from './types';

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

/** Ranks stops: exact/prefix matches first, then substring matches (English, Bengali or district). */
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
    if (score >= 0) scored.push({ s, score: score + (s.is_popular ? 5 : 0) });
  }
  scored.sort((a, b) => b.score - a.score || a.s.name.localeCompare(b.s.name));
  return scored.slice(0, limit).map((x) => x.s);
}
