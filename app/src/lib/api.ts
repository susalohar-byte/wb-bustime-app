import { demoRoutes, demoStops, demoTrips } from './demo-data';
import { getJSON, setJSON } from './storage';
import { isConfigured, supabase } from './supabase';
import {
  DEFAULT_CONFIG,
  type AppConfig,
  type Departure,
  type FeedbackInput,
  type RouteDetail,
  type RouteSummary,
  type RouteTrip,
  type SearchResult,
  type Stop,
  type TripDetail,
} from './types';

export interface Fetched<T> {
  data: T;
  /** true when served from the offline cache because the network failed */
  stale: boolean;
}

const CACHE = 'wbbt:cache:';
const TIMEOUT_MS = 12000;

function withTimeout<T>(p: PromiseLike<T>, ms = TIMEOUT_MS): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const id = setTimeout(() => reject(new Error('timeout')), ms);
    Promise.resolve(p).then(
      (v) => {
        clearTimeout(id);
        resolve(v);
      },
      (e) => {
        clearTimeout(id);
        reject(e);
      },
    );
  });
}

/** Network-first with offline fallback to the last good response. */
async function networkFirst<T>(key: string, fetcher: () => Promise<T>): Promise<Fetched<T>> {
  try {
    const data = await withTimeout(fetcher());
    void setJSON(CACHE + key, data);
    return { data, stale: false };
  } catch (err) {
    const cached = await getJSON<T>(CACHE + key);
    if (cached != null) return { data: cached, stale: true };
    throw err;
  }
}

function sb() {
  if (!supabase) throw new Error('Supabase not configured');
  return supabase;
}

function check<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  if (res.data == null) throw new Error('No data');
  return res.data;
}

const STOP_COLS = 'id,name,name_bn,district,is_popular';

// ---------------------------------------------------------------- config
export async function fetchConfig(): Promise<Fetched<AppConfig>> {
  if (!isConfigured) return { data: { ...DEFAULT_CONFIG, data_version: 1 }, stale: false };
  return networkFirst('config', async () => {
    const row = check(await sb().from('app_config').select('*').eq('id', 1).single());
    return { ...DEFAULT_CONFIG, ...(row as unknown as Partial<AppConfig>) };
  });
}

// ---------------------------------------------------------------- stops / routes (versioned cache)
interface Versioned<T> {
  v: number;
  data: T;
}

async function versioned<T>(key: string, version: number, fetcher: () => Promise<T>): Promise<Fetched<T>> {
  const cached = await getJSON<Versioned<T>>(CACHE + key);
  if (cached && cached.v === version && version > 0) return { data: cached.data, stale: false };
  try {
    const data = await withTimeout(fetcher(), 20000);
    void setJSON(CACHE + key, { v: version, data });
    return { data, stale: false };
  } catch (err) {
    if (cached) return { data: cached.data, stale: true };
    throw err;
  }
}

export async function fetchStops(version: number): Promise<Fetched<Stop[]>> {
  if (!isConfigured) return { data: demoStops, stale: false };
  return versioned('stops', version, async () => {
    const all: Stop[] = [];
    const page = 1000;
    for (let from = 0; ; from += page) {
      const rows = check(
        await sb().from('stops').select(STOP_COLS).order('name').range(from, from + page - 1),
      ) as Stop[];
      all.push(...rows);
      if (rows.length < page) break;
    }
    return all;
  });
}

export async function fetchRoutes(version: number): Promise<Fetched<RouteSummary[]>> {
  if (!isConfigured) {
    return {
      data: demoRoutes.map((r) => ({
        id: r.id, code: r.code, name: r.name, name_bn: r.name_bn, is_featured: r.is_featured,
        stop_ids: r.stops.map((s) => s.stop_id),
      })),
      stale: false,
    };
  }
  return versioned('routes', version, async () => {
    const rows = check(
      await sb()
        .from('routes')
        .select('id,code,name,name_bn,is_featured,route_stops(seq,stop_id)')
        .eq('is_active', true)
        .order('name'),
    ) as {
      id: string; code: string | null; name: string; name_bn: string | null; is_featured: boolean;
      route_stops: { seq: number; stop_id: string }[];
    }[];
    return rows.map((r) => ({
      id: r.id, code: r.code, name: r.name, name_bn: r.name_bn, is_featured: r.is_featured,
      stop_ids: [...(r.route_stops ?? [])].sort((a, b) => a.seq - b.seq).map((s) => s.stop_id),
    }));
  });
}

// ---------------------------------------------------------------- search
export async function searchTrips(fromId: string, toId: string): Promise<Fetched<SearchResult[]>> {
  if (!isConfigured) return { data: demoSearch(fromId, toId), stale: false };
  return networkFirst(`search:${fromId}:${toId}`, async () => {
    const rows = check(await sb().rpc('search_trips', { p_from: fromId, p_to: toId })) as SearchResult[];
    return rows.map((r) => ({ ...r, fare: r.fare == null ? null : Number(r.fare) }));
  });
}

export async function fetchDepartures(stopId: string): Promise<Fetched<Departure[]>> {
  if (!isConfigured) return { data: demoDepartures(stopId), stale: false };
  return networkFirst(`dep:${stopId}`, async () => {
    return check(await sb().rpc('stop_departures', { p_stop: stopId })) as Departure[];
  });
}

// ---------------------------------------------------------------- trip
export async function fetchTrip(tripId: string): Promise<Fetched<TripDetail>> {
  if (!isConfigured) return { data: demoTrip(tripId), stale: false };
  return networkFirst(`trip:${tripId}`, async () => {
    const t = check(
      await sb()
        .from('trips')
        .select(
          `id,route_id,bus_name,bus_number,operator,bus_type,direction,days,fare,contact_phone,notes,
           route:routes(name,name_bn),
           trip_stops(seq,arr_min,dep_min,stop:stops(${STOP_COLS}))`,
        )
        .eq('id', tripId)
        .single(),
    ) as unknown as Omit<TripDetail, 'stops' | 'route_name' | 'route_name_bn'> & {
      route: { name: string; name_bn: string | null } | null;
      trip_stops: { seq: number; arr_min: number | null; dep_min: number | null; stop: Stop }[];
    };
    return {
      id: t.id, route_id: t.route_id, bus_name: t.bus_name, bus_number: t.bus_number, operator: t.operator,
      bus_type: t.bus_type, direction: t.direction, days: t.days ?? [], fare: t.fare == null ? null : Number(t.fare),
      contact_phone: t.contact_phone, notes: t.notes,
      route_name: t.route?.name ?? '', route_name_bn: t.route?.name_bn ?? null,
      stops: [...(t.trip_stops ?? [])].filter((s) => s.stop).sort((a, b) => a.seq - b.seq),
    };
  });
}

// ---------------------------------------------------------------- route
export async function fetchRoute(routeId: string): Promise<Fetched<RouteDetail>> {
  if (!isConfigured) return { data: demoRoute(routeId), stale: false };
  return networkFirst(`route:${routeId}`, async () => {
    const r = check(
      await sb()
        .from('routes')
        .select(
          `id,code,name,name_bn,description,
           route_stops(seq,offset_min,distance_km,stop:stops(${STOP_COLS})),
           trips(id,bus_name,bus_type,direction,days,is_active,trip_stops(seq,arr_min,dep_min,stop_id))`,
        )
        .eq('id', routeId)
        .single(),
    ) as unknown as {
      id: string; code: string | null; name: string; name_bn: string | null; description: string | null;
      route_stops: { seq: number; offset_min: number; distance_km: number | null; stop: Stop }[];
      trips: {
        id: string; bus_name: string | null; bus_type: RouteTrip['bus_type']; direction: 'up' | 'down';
        days: number[]; is_active: boolean;
        trip_stops: { seq: number; arr_min: number | null; dep_min: number | null; stop_id: string }[];
      }[];
    };
    const trips: RouteTrip[] = (r.trips ?? [])
      .filter((t) => t.is_active && t.trip_stops?.length)
      .map((t) => {
        const ts = [...t.trip_stops].sort((a, b) => a.seq - b.seq);
        const first = ts[0];
        const last = ts[ts.length - 1];
        return {
          id: t.id, bus_name: t.bus_name, bus_type: t.bus_type, direction: t.direction, days: t.days ?? [],
          first_min: first.dep_min ?? first.arr_min ?? 0,
          last_min: last.arr_min ?? last.dep_min ?? 0,
          origin_id: first.stop_id, destination_id: last.stop_id,
        };
      })
      .sort((a, b) => (a.first_min % 1440) - (b.first_min % 1440));
    return {
      id: r.id, code: r.code, name: r.name, name_bn: r.name_bn, description: r.description,
      stops: [...(r.route_stops ?? [])]
        .filter((s) => s.stop)
        .sort((a, b) => a.seq - b.seq)
        .map((s) => ({ stop: s.stop, offset_min: s.offset_min, distance_km: s.distance_km == null ? null : Number(s.distance_km) })),
      trips,
    };
  });
}

// ---------------------------------------------------------------- feedback
export async function sendFeedback(input: FeedbackInput): Promise<void> {
  if (!isConfigured) return;
  const { error } = await withTimeout(
    sb().from('feedback').insert({
      kind: input.kind,
      trip_id: input.trip_id ?? null,
      stop_id: input.stop_id ?? null,
      message: input.message.trim().slice(0, 2000),
      contact: input.contact?.trim().slice(0, 200) || null,
    }),
  );
  if (error) throw new Error(error.message);
}

// ================================================================ demo implementations
const stopById = (id: string) => demoStops.find((s) => s.id === id);
const nameOf = (id: string) => stopById(id)?.name ?? '';

function demoSearch(fromId: string, toId: string): SearchResult[] {
  const out: SearchResult[] = [];
  for (const t of demoTrips) {
    const a = t.stops.findIndex((s) => s.stop_id === fromId);
    const b = t.stops.findIndex((s) => s.stop_id === toId);
    if (a < 0 || b < 0 || b <= a) continue;
    const route = demoRoutes.find((r) => r.id === t.route_id)!;
    out.push({
      trip_id: t.id, route_id: t.route_id, route_name: route.name, route_name_bn: route.name_bn,
      bus_name: t.bus_name, bus_number: null, operator: null, bus_type: t.bus_type, days: t.days, fare: t.fare,
      dep_min: t.stops[a].min, arr_min: t.stops[b].min, stops_between: b - a - 1,
      origin_name: nameOf(t.stops[0].stop_id), destination_name: nameOf(t.stops[t.stops.length - 1].stop_id),
    });
  }
  return out.sort((x, y) => (x.dep_min % 1440) - (y.dep_min % 1440));
}

function demoDepartures(stopId: string): Departure[] {
  const out: Departure[] = [];
  for (const t of demoTrips) {
    const i = t.stops.findIndex((s) => s.stop_id === stopId);
    if (i < 0) continue;
    const route = demoRoutes.find((r) => r.id === t.route_id)!;
    out.push({
      trip_id: t.id, route_id: t.route_id, route_name: route.name, bus_name: t.bus_name, bus_type: t.bus_type,
      days: t.days, time_min: t.stops[i].min,
      origin_name: nameOf(t.stops[0].stop_id), destination_name: nameOf(t.stops[t.stops.length - 1].stop_id),
      is_last: i === t.stops.length - 1,
    });
  }
  return out.sort((x, y) => (x.time_min % 1440) - (y.time_min % 1440));
}

function demoTrip(id: string): TripDetail {
  const t = demoTrips.find((x) => x.id === id);
  if (!t) throw new Error('Trip not found');
  const route = demoRoutes.find((r) => r.id === t.route_id)!;
  return {
    id: t.id, route_id: t.route_id, route_name: route.name, route_name_bn: route.name_bn,
    bus_name: t.bus_name, bus_number: null, operator: null, bus_type: t.bus_type, direction: t.direction,
    days: t.days, fare: t.fare, contact_phone: null, notes: null,
    stops: t.stops.map((s, i) => ({ seq: i + 1, stop: stopById(s.stop_id)!, arr_min: s.min, dep_min: s.min })),
  };
}

function demoRoute(id: string): RouteDetail {
  const r = demoRoutes.find((x) => x.id === id);
  if (!r) throw new Error('Route not found');
  return {
    id: r.id, code: r.code, name: r.name, name_bn: r.name_bn, description: null,
    stops: r.stops.map((s) => ({ stop: stopById(s.stop_id)!, offset_min: s.offset_min, distance_km: s.distance_km })),
    trips: demoTrips
      .filter((t) => t.route_id === id)
      .map((t) => ({
        id: t.id, bus_name: t.bus_name, bus_type: t.bus_type, direction: t.direction, days: t.days,
        first_min: t.stops[0].min, last_min: t.stops[t.stops.length - 1].min,
        origin_id: t.stops[0].stop_id, destination_id: t.stops[t.stops.length - 1].stop_id,
      }))
      .sort((a, b) => a.first_min - b.first_min),
  };
}
