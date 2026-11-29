import { api } from './api';
import type { Trip, TripDetail } from './types';

/** First timing of a trip (departure, else arrival, of the first stop). */
export function firstTime(stops: { arr_min: number | null; dep_min: number | null }[]): number | null {
  const s = stops[0];
  if (!s) return null;
  return s.dep_min ?? s.arr_min;
}

/**
 * Shift every time by `shift` minutes, keeping the trip continuous: all times move together and the first
 * time is brought back into 00:00–23:59 (later stops stay ≥ 1440 when they run past midnight).
 */
function shiftTimes(stops: TripDetail['stops'], shift: number) {
  const first = firstTime(stops);
  const k = first === null ? 0 : Math.floor((first + shift) / 1440);
  const f = (v: number | null) => (v === null ? null : v + shift - k * 1440);
  return stops.map((s) => ({ stop_id: s.stop_id, arr_min: f(s.arr_min), dep_min: f(s.dep_min) }));
}

/**
 * Copy a trip (and its stop timings) with every time shifted by `shiftMin`. Returns the new trip id.
 *
 * The copy is made server-side (POST /trips/:id/duplicate). That endpoint wraps each time into the
 * day independently, which breaks trips that cross midnight after the shift (e.g. 23:10 → 02:20 would be
 * stored as arriving before it departs). If the copy's times differ from the continuous shift, they are
 * corrected with one atomic PUT; if that fails the copy is removed again.
 */
export async function duplicateTrip(tripId: string, shiftMin: number): Promise<string> {
  const src = await api.get<TripDetail>(`/api/admin/trips/${tripId}`);
  const copy = await api.post<Trip>(`/api/admin/trips/${tripId}/duplicate`, { shift_min: shiftMin });
  const expected = shiftTimes(src.stops, shiftMin);
  if (expected.length === 0) return copy.id;
  try {
    const got = await api.get<TripDetail>(`/api/admin/trips/${copy.id}`);
    const same =
      got.stops.length === expected.length &&
      got.stops.every((s, i) => s.stop_id === expected[i]!.stop_id && s.arr_min === expected[i]!.arr_min && s.dep_min === expected[i]!.dep_min);
    if (!same) await api.put<TripDetail>(`/api/admin/trips/${copy.id}/stops`, { rows: expected });
  } catch (e) {
    await api.del(`/api/admin/trips/${copy.id}`).catch(() => undefined);
    throw e;
  }
  return copy.id;
}
