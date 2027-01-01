import { distanceKm } from './geo';
import type { RouteSummary } from './types';

export type Coord = { lat: number; lng: number };

/**
 * The road between two chosen stands, as a list of positions: the most detailed of our routes that
 * links them (most stands on the way) without being a long detour. A straight line when no route does.
 */
export function pathBetween(fromId: string | null, toId: string | null, routes: RouteSummary[], coordOf: Map<string, Coord>): Coord[] | null {
  const a = fromId ? coordOf.get(fromId) : undefined;
  const b = toId ? coordOf.get(toId) : undefined;
  if (!fromId || !toId || !a || !b) return null;
  const cands: { cs: Coord[]; km: number }[] = [];
  for (const r of routes) {
    const x = r.stop_ids.indexOf(fromId);
    const y = r.stop_ids.indexOf(toId);
    if (x < 0 || y < 0 || x === y) continue;
    const ids = x < y ? r.stop_ids.slice(x, y + 1) : r.stop_ids.slice(y, x + 1).reverse();
    const cs = ids.map((id) => coordOf.get(id)).filter((c): c is Coord => !!c);
    if (cs.length < 2) continue;
    let km = 0;
    for (let i = 1; i < cs.length; i++) km += distanceKm(cs[i - 1]!, cs[i]!);
    cands.push({ cs, km });
  }
  const minKm = Math.min(...cands.map((c) => c.km));
  return cands.filter((c) => c.km <= minKm * 1.35).sort((p, q) => q.cs.length - p.cs.length)[0]?.cs ?? [a, b];
}
