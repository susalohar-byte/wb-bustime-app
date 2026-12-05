import type { RouteSummary, Stop, TripStop } from './types';

const MAX_GAP = 14;

/**
 * Official timetables often list only the start, the end and one "via" town. To show the
 * whole journey, fill each gap between two listed stops with the intermediate stoppages of
 * a road route in our database that connects them (shortest match wins). Filled-in stops
 * are flagged `inferred` and carry no times.
 */
export function fillPath(stops: TripStop[], routes: RouteSummary[], stopMap: Map<string, Stop>): TripStop[] {
  if (stops.length < 2) return stops;
  const have = new Set(stops.map((s) => s.stop.id));
  const out: TripStop[] = [stops[0]];
  for (let i = 1; i < stops.length; i++) {
    const a = stops[i - 1].stop.id;
    const b = stops[i].stop.id;
    let best: string[] | null = null;
    for (const r of routes) {
      const x = r.stop_ids.indexOf(a);
      const y = r.stop_ids.indexOf(b);
      if (x < 0 || y < 0 || Math.abs(x - y) < 2) continue;
      const mid = x < y ? r.stop_ids.slice(x + 1, y) : r.stop_ids.slice(y + 1, x).reverse();
      if (mid.length > MAX_GAP || mid.some((id) => have.has(id))) continue;
      if (!best || mid.length < best.length) best = mid;
    }
    for (const id of best ?? []) {
      const stop = stopMap.get(id);
      if (stop) out.push({ seq: 0, stop, arr_min: null, dep_min: null, inferred: true });
    }
    out.push(stops[i]);
  }
  return out.map((s, i) => ({ ...s, seq: i + 1 }));
}

const ROAD_FACTOR = 1.25; // road distance ≈ straight-line distance × 1.25
const AVG_KMH = 32; // typical bus speed including halts

type Coord = { lat: number; lng: number };

/**
 * Fill `est_min` for stops without a timetable time. Between two stops with known times the
 * estimate is interpolated by distance; after the last known time it is extrapolated at a
 * typical bus speed. Stops whose position is unknown get no estimate.
 */
export function estimateTimes(
  stops: TripStop[],
  coordOf: (s: Stop) => Coord | null,
  distanceKm: (a: Coord, b: Coord) => number,
): TripStop[] {
  const known = (s: TripStop) => s.dep_min ?? s.arr_min;
  if (!stops.some((s) => known(s) == null) || !stops.some((s) => known(s) != null)) return stops;
  // cumulative road distance. A stop whose position is unknown gets no distance (so no estimate),
  // but the chain carries on from the last located stop instead of breaking for everything after it.
  const cum: (number | null)[] = [];
  let prev: Coord | null = null;
  let total = 0;
  for (const s of stops) {
    const c = coordOf(s.stop);
    if (!c) {
      cum.push(null);
      continue;
    }
    if (prev) total += distanceKm(prev, c) * ROAD_FACTOR;
    cum.push(total);
    prev = c;
  }
  const out = stops.map((s) => ({ ...s }));
  let lastKnown = -1;
  for (let i = 0; i < out.length; i++) {
    if (known(out[i]) == null) continue;
    if (lastKnown >= 0 && i - lastKnown > 1) {
      const t0 = known(out[lastKnown])!;
      const t1 = out[i].arr_min ?? out[i].dep_min!;
      const d0 = cum[lastKnown];
      const d1 = cum[i];
      for (let k = lastKnown + 1; k < i; k++) {
        const dk = cum[k];
        if (d0 != null && d1 != null && dk != null && d1 > d0 && t1 > t0) out[k].est_min = Math.round(t0 + ((dk - d0) / (d1 - d0)) * (t1 - t0));
      }
    }
    lastKnown = i;
  }
  if (lastKnown >= 0) {
    const t0 = known(out[lastKnown])!;
    const d0 = cum[lastKnown];
    for (let k = lastKnown + 1; k < out.length; k++) {
      const dk = cum[k];
      if (d0 != null && dk != null && dk > d0) out[k].est_min = Math.round((t0 + ((dk - d0) / AVG_KMH) * 60) / 5) * 5;
    }
  }
  return out;
}
