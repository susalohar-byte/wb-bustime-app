import { supabase } from './supabase';
import type { Trip, TripStop } from './types';

/** First timing of a trip (departure, else arrival, of the first stop). */
export function firstTime(stops: Pick<TripStop, 'arr_min' | 'dep_min'>[]): number | null {
  const s = stops[0];
  if (!s) return null;
  return s.dep_min ?? s.arr_min;
}

/** Copy a trip (and its stop timings) shifted so the first stop departs at `newStartMin`. Returns the new trip id. */
export async function duplicateTrip(tripId: string, newStartMin: number): Promise<string> {
  const t = await supabase.from('trips').select('*').eq('id', tripId).single();
  if (t.error) throw t.error;
  const ts = await supabase.from('trip_stops').select('*').eq('trip_id', tripId).order('seq');
  if (ts.error) throw ts.error;
  const trip = t.data as Trip;
  const stops = (ts.data ?? []) as TripStop[];

  const { id: _id, created_at: _c, updated_at: _u, ...rest } = trip;
  void _id;
  void _c;
  void _u;
  const ins = await supabase.from('trips').insert(rest).select('id').single();
  if (ins.error) throw ins.error;
  const newId = (ins.data as { id: string }).id;

  const start = firstTime(stops);
  if (stops.length > 0 && start !== null) {
    const delta = newStartMin - start;
    const shift = (m: number | null) => {
      if (m === null) return null;
      let v = m + delta;
      while (v < 0) v += 1440;
      return v;
    };
    const rows = stops.map((s) => ({
      trip_id: newId,
      seq: s.seq,
      stop_id: s.stop_id,
      arr_min: shift(s.arr_min),
      dep_min: shift(s.dep_min),
    }));
    const r = await supabase.from('trip_stops').insert(rows);
    if (r.error) {
      // roll back the half-created copy
      await supabase.from('trips').delete().eq('id', newId);
      throw r.error;
    }
  }
  return newId;
}
