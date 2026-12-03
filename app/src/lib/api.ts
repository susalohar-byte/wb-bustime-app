import { demoRoutes, demoStops, demoTrips } from './demo-data';
import { API_URL, isConfigured } from './server';
import { getJSON, setJSON } from './storage';
import {
  DEFAULT_CONFIG,
  type AppConfig,
  type BusSummary,
  type Departure,
  type FeedbackInput,
  type RouteDetail,
  type RouteSummary,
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

/** Current timetable version — appended to requests so the edge cache refreshes after admin edits. */
let dataVersion = 0;

async function request<T>(path: string, init?: RequestInit, timeoutMs = TIMEOUT_MS): Promise<T> {
  const ctrl = new AbortController();
  const id = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(API_URL + path, {
      ...init,
      signal: ctrl.signal,
      headers: { Accept: 'application/json', ...(init?.body ? { 'Content-Type': 'application/json' } : {}) },
    });
    const body = (await res.json().catch(() => null)) as unknown;
    if (!res.ok) {
      const msg = body && typeof body === 'object' && 'error' in body ? String((body as { error: unknown }).error) : `HTTP ${res.status}`;
      throw new Error(msg);
    }
    return body as T;
  } finally {
    clearTimeout(id);
  }
}

const get = <T>(path: string, timeoutMs?: number) =>
  request<T>(`${path}${path.includes('?') ? '&' : '?'}v=${dataVersion}`, undefined, timeoutMs);

const memory = new Map<string, { v: number; data: unknown }>();

/**
 * Timetable data only changes when the server's data_version changes, so an answer
 * cached under the current version is still correct: return it instantly (memory, then
 * disk) without touching the network. Otherwise fetch, and fall back to the last good
 * answer when offline.
 */
async function networkFirst<T>(key: string, fetcher: () => Promise<T>): Promise<Fetched<T>> {
  const v = dataVersion;
  const mem = memory.get(key);
  if (mem && mem.v === v && v > 0) return { data: mem.data as T, stale: false };
  const cached = await getJSON<{ v: number; data: T } | T>(CACHE + key);
  const entry = cached && typeof cached === 'object' && 'v' in cached && 'data' in cached ? (cached as { v: number; data: T }) : null;
  if (entry && entry.v === v && v > 0) {
    memory.set(key, entry);
    return { data: entry.data, stale: false };
  }
  try {
    const data = await fetcher();
    memory.set(key, { v, data });
    void setJSON(CACHE + key, { v, data });
    return { data, stale: false };
  } catch (err) {
    if (entry) return { data: entry.data, stale: true };
    if (cached != null && !entry) return { data: cached as T, stale: true }; // entry saved by an older app version
    throw err;
  }
}

const enc = encodeURIComponent;

// ---------------------------------------------------------------- config
export async function fetchConfig(): Promise<Fetched<AppConfig>> {
  if (!isConfigured) return { data: { ...DEFAULT_CONFIG, data_version: 1 }, stale: false };
  let res: Fetched<AppConfig>;
  try {
    const row = await request<Partial<AppConfig>>('/api/config');
    res = { data: { ...DEFAULT_CONFIG, ...row }, stale: false };
    void setJSON(CACHE + 'config', res.data);
  } catch (err) {
    const cached = await getJSON<AppConfig>(CACHE + 'config');
    if (!cached || typeof cached !== 'object' || !('data_version' in cached)) throw err;
    res = { data: { ...DEFAULT_CONFIG, ...cached }, stale: true };
  }
  dataVersion = res.data.data_version;
  return res;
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
    const data = await fetcher();
    void setJSON(CACHE + key, { v: version, data });
    return { data, stale: false };
  } catch (err) {
    if (cached) return { data: cached.data, stale: true };
    throw err;
  }
}

export async function fetchStops(version: number): Promise<Fetched<Stop[]>> {
  if (!isConfigured) return { data: demoStops, stale: false };
  return versioned('stops', version, () => get<Stop[]>('/api/stops', 25000));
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
  return versioned('routes', version, () => get<RouteSummary[]>('/api/routes', 25000));
}

// ---------------------------------------------------------------- search / departures / trip / route
export async function searchTrips(fromId: string, toId: string): Promise<Fetched<SearchResult[]>> {
  if (!isConfigured) return { data: demoSearch(fromId, toId), stale: false };
  return networkFirst(`search:${fromId}:${toId}`, () => get<SearchResult[]>(`/api/search?from=${enc(fromId)}&to=${enc(toId)}`));
}

export async function fetchDepartures(stopId: string): Promise<Fetched<Departure[]>> {
  if (!isConfigured) return { data: demoDepartures(stopId), stale: false };
  return networkFirst(`dep:${stopId}`, () => get<Departure[]>(`/api/stops/${enc(stopId)}/departures`));
}

export async function fetchTrip(tripId: string): Promise<Fetched<TripDetail>> {
  if (!isConfigured) return { data: demoTrip(tripId), stale: false };
  return networkFirst(`trip:${tripId}`, () => get<TripDetail>(`/api/trips/${enc(tripId)}`));
}

export async function fetchRoute(routeId: string): Promise<Fetched<RouteDetail>> {
  if (!isConfigured) return { data: demoRoute(routeId), stale: false };
  return networkFirst(`route:${routeId}`, () => get<RouteDetail>(`/api/routes/${enc(routeId)}`));
}

// ---------------------------------------------------------------- all buses (for search by bus name)
let busesInFlight: { v: number; p: Promise<Fetched<BusSummary[]>>; listeners: ((soFar: BusSummary[], done: number, total: number) => void)[] } | null = null;

/** All buses, for search by bus name. Concurrent callers share one download (home pre-loads it in the background). */
export function fetchBuses(
  version: number,
  routes: RouteSummary[],
  stopName: (id: string) => string,
  onPartial?: (soFar: BusSummary[], done: number, total: number) => void,
): Promise<Fetched<BusSummary[]>> {
  if (busesInFlight && busesInFlight.v === version) {
    if (onPartial) busesInFlight.listeners.push(onPartial);
    return busesInFlight.p;
  }
  const listeners = onPartial ? [onPartial] : [];
  const entry = {
    v: version,
    listeners,
    p: loadBuses(version, routes, stopName, (a, b, c) => listeners.forEach((l) => l(a, b, c))).finally(() => {
      if (busesInFlight === entry) busesInFlight = null;
    }),
  };
  busesInFlight = entry;
  return entry.p;
}

async function loadBuses(
  version: number,
  routes: RouteSummary[],
  stopName: (id: string) => string,
  onPartial?: (soFar: BusSummary[], done: number, total: number) => void,
): Promise<Fetched<BusSummary[]>> {
  if (!isConfigured) {
    return {
      data: demoTrips.map((t) => {
        const r = demoRoutes.find((x) => x.id === t.route_id)!;
        return {
          trip_id: t.id, route_id: t.route_id, bus_name: t.bus_name, bus_number: null, operator: null, bus_type: t.bus_type,
          days: t.days, route_name: r.name, route_name_bn: r.name_bn, first_min: t.stops[0].min,
          origin_name: nameOf(t.stops[0].stop_id), destination_name: nameOf(t.stops[t.stops.length - 1].stop_id),
        };
      }),
      stale: false,
    };
  }
  return versioned('buses', version, async () => {
    try {
      return await get<BusSummary[]>('/api/buses', 25000);
    } catch (e) {
      // Older servers have no /api/buses: build the list from the route pages instead.
      if (!(e instanceof Error) || !/not found|404/i.test(e.message)) throw e;
      const out: BusSummary[] = [];
      let next = 0;
      let done = 0;
      const worker = async () => {
        while (next < routes.length) {
          const r = routes[next++];
          const d = await get<RouteDetail>(`/api/routes/${enc(r.id)}`).catch(() => null);
          for (const t of d?.trips ?? []) {
            out.push({
              trip_id: t.id, route_id: r.id, bus_name: t.bus_name, bus_number: null, operator: null, bus_type: t.bus_type,
              days: t.days, route_name: r.name, route_name_bn: r.name_bn, first_min: t.first_min,
              origin_name: stopName(t.origin_id), destination_name: stopName(t.destination_id),
            });
          }
          done++;
          if (onPartial && (done % 12 === 0 || done === routes.length)) onPartial([...out], done, routes.length);
        }
      };
      await Promise.all(Array.from({ length: 12 }, worker));
      return out;
    }
  });
}

// ---------------------------------------------------------------- feedback
export async function sendFeedback(input: FeedbackInput): Promise<void> {
  if (!isConfigured) return;
  await request('/api/feedback', {
    method: 'POST',
    body: JSON.stringify({
      kind: input.kind,
      trip_id: input.trip_id ?? null,
      stop_id: input.stop_id ?? null,
      message: input.message.trim().slice(0, 2000),
      contact: input.contact?.trim().slice(0, 200) || null,
    }),
  });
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
  return out.sort((x, y) => ((x.dep_min ?? 0) % 1440) - ((y.dep_min ?? 0) % 1440));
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
  return out.sort((x, y) => ((x.time_min ?? 0) % 1440) - ((y.time_min ?? 0) % 1440));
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
