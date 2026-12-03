import { Hono, type Context } from 'hono';

import { HttpError, insertStmt, out, outAll, uuid } from './db';
import type { AppEnv } from './env';

export const publicApi = new Hono<AppEnv>();

const ORIGIN_SQL = `(SELECT s.name FROM trip_stops x JOIN stops s ON s.id = x.stop_id WHERE x.trip_id = t.id ORDER BY x.seq ASC LIMIT 1)`;
const DEST_SQL = `(SELECT s.name FROM trip_stops x JOIN stops s ON s.id = x.stop_id WHERE x.trip_id = t.id ORDER BY x.seq DESC LIMIT 1)`;

/**
 * Edge-cache public GETs. The app adds ?v=<data_version> so any admin change
 * produces new cache keys; un-versioned requests are cached briefly.
 */
async function cached(c: Context<AppEnv>, ttlVersioned: number, ttlPlain: number, build: () => Promise<unknown>) {
  const url = new URL(c.req.url);
  const ttl = url.searchParams.has('v') ? ttlVersioned : ttlPlain;
  const cache = typeof caches !== 'undefined' ? caches.default : null;
  const key = new Request(url.toString(), { method: 'GET' });
  if (cache && ttl > 0) {
    const hit = await cache.match(key);
    if (hit) return hit;
  }
  const body = await build();
  const res = new Response(JSON.stringify(body), {
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': `public, max-age=${Math.min(ttl, 60)}, s-maxage=${ttl}`,
      'access-control-allow-origin': '*',
    },
  });
  if (cache && ttl > 0) c.executionCtx.waitUntil(cache.put(key, res.clone()));
  return res;
}

publicApi.get('/config', (c) =>
  cached(c, 30, 30, async () => {
    const row = await c.env.DB.prepare('SELECT * FROM app_config WHERE id = 1').first();
    return out(row);
  }),
);

publicApi.get('/stops', (c) =>
  cached(c, 86400, 120, async () => {
    const { results } = await c.env.DB.prepare(
      'SELECT id, name, name_bn, district, pincode, is_popular, lat, lng FROM stops ORDER BY name',
    ).all();
    return outAll(results);
  }),
);

publicApi.get('/routes', (c) =>
  cached(c, 86400, 120, async () => {
    const db = c.env.DB;
    const [routes, rs] = await db.batch([
      db.prepare('SELECT id, code, name, name_bn, is_featured FROM routes WHERE is_active = 1 ORDER BY name'),
      db.prepare(
        'SELECT rs.route_id, rs.stop_id FROM route_stops rs JOIN routes r ON r.id = rs.route_id AND r.is_active = 1 ORDER BY rs.route_id, rs.seq',
      ),
    ]);
    const byRoute = new Map<string, string[]>();
    for (const r of rs.results as { route_id: string; stop_id: string }[]) {
      const list = byRoute.get(r.route_id) ?? [];
      list.push(r.stop_id);
      byRoute.set(r.route_id, list);
    }
    return outAll(routes.results as Record<string, unknown>[]).map((r) => ({
      ...r,
      stop_ids: byRoute.get(r.id as string) ?? [],
    }));
  }),
);

/** Compact list of every active bus (trip) — the app filters it locally for "search by bus name". */
publicApi.get('/buses', (c) =>
  cached(c, 86400, 120, async () => {
    const { results } = await c.env.DB.prepare(
      `SELECT t.id AS trip_id, t.route_id, t.bus_name, t.bus_number, t.operator, t.bus_type, t.days,
              r.name AS route_name, r.name_bn AS route_name_bn,
              (SELECT COALESCE(dep_min, arr_min) FROM trip_stops WHERE trip_id = t.id ORDER BY seq ASC LIMIT 1) AS first_min,
              ${ORIGIN_SQL} AS origin_name, ${DEST_SQL} AS destination_name
       FROM trips t JOIN routes r ON r.id = t.route_id AND r.is_active = 1
       WHERE t.is_active = 1 AND EXISTS (SELECT 1 FROM trip_stops WHERE trip_id = t.id)
       ORDER BY t.bus_name, first_min`,
    ).all();
    return outAll(results);
  }),
);

publicApi.get('/search', (c) => {
  const from = c.req.query('from');
  const to = c.req.query('to');
  if (!from || !to) throw new HttpError(400, 'from and to are required');
  return cached(c, 86400, 60, async () => {
    const { results } = await c.env.DB.prepare(
      `SELECT t.id AS trip_id, t.route_id, r.name AS route_name, r.name_bn AS route_name_bn,
              t.bus_name, t.bus_number, t.operator, t.bus_type, t.days, t.fare,
              COALESCE(a.dep_min, a.arr_min) AS dep_min, COALESCE(b.arr_min, b.dep_min) AS arr_min,
              b.seq - a.seq - 1 AS stops_between,
              ${ORIGIN_SQL} AS origin_name, ${DEST_SQL} AS destination_name
       FROM trip_stops a
       JOIN trip_stops b ON b.trip_id = a.trip_id AND b.seq > a.seq
       JOIN trips t  ON t.id = a.trip_id AND t.is_active = 1
       JOIN routes r ON r.id = t.route_id AND r.is_active = 1
       WHERE a.stop_id = ?1 AND b.stop_id = ?2
       ORDER BY COALESCE(a.dep_min, a.arr_min) IS NULL, COALESCE(a.dep_min, a.arr_min) % 1440`,
    )
      .bind(from, to)
      .all();
    return outAll(results);
  });
});

publicApi.get('/stops/:id/departures', (c) =>
  cached(c, 86400, 60, async () => {
    const { results } = await c.env.DB.prepare(
      `SELECT t.id AS trip_id, t.route_id, r.name AS route_name, t.bus_name, t.bus_type, t.days,
              COALESCE(a.dep_min, a.arr_min) AS time_min,
              ${ORIGIN_SQL} AS origin_name, ${DEST_SQL} AS destination_name,
              NOT EXISTS (SELECT 1 FROM trip_stops y WHERE y.trip_id = t.id AND y.seq > a.seq) AS is_last
       FROM trip_stops a
       JOIN trips t  ON t.id = a.trip_id AND t.is_active = 1
       JOIN routes r ON r.id = t.route_id AND r.is_active = 1
       WHERE a.stop_id = ?1
       ORDER BY COALESCE(a.dep_min, a.arr_min) IS NULL, COALESCE(a.dep_min, a.arr_min) % 1440`,
    )
      .bind(c.req.param('id'))
      .all();
    return outAll(results);
  }),
);

publicApi.get('/trips/:id', (c) =>
  cached(c, 86400, 60, async () => {
    const db = c.env.DB;
    const id = c.req.param('id');
    const [t, s] = await db.batch([
      db
        .prepare(
          `SELECT t.id, t.route_id, t.bus_name, t.bus_number, t.operator, t.bus_type, t.direction, t.days, t.fare,
                  t.contact_phone, t.notes, t.source, r.name AS route_name, r.name_bn AS route_name_bn
           FROM trips t JOIN routes r ON r.id = t.route_id
           WHERE t.id = ?1 AND t.is_active = 1 AND r.is_active = 1`,
        )
        .bind(id),
      db
        .prepare(
          `SELECT ts.seq, ts.arr_min, ts.dep_min, s.id, s.name, s.name_bn, s.district, s.is_popular
           FROM trip_stops ts JOIN stops s ON s.id = ts.stop_id WHERE ts.trip_id = ?1 ORDER BY ts.seq`,
        )
        .bind(id),
    ]);
    const trip = out(t.results[0] as Record<string, unknown> | undefined ?? null);
    if (!trip) throw new HttpError(404, 'Trip not found');
    return {
      ...trip,
      stops: (s.results as Record<string, unknown>[]).map((r) => ({
        seq: r.seq,
        arr_min: r.arr_min,
        dep_min: r.dep_min,
        stop: { id: r.id, name: r.name, name_bn: r.name_bn, district: r.district, is_popular: r.is_popular === 1 },
      })),
    };
  }),
);

publicApi.get('/routes/:id', (c) =>
  cached(c, 86400, 60, async () => {
    const db = c.env.DB;
    const id = c.req.param('id');
    const [r, rs, trips] = await db.batch([
      db.prepare('SELECT id, code, name, name_bn, description FROM routes WHERE id = ?1 AND is_active = 1').bind(id),
      db
        .prepare(
          `SELECT rs.offset_min, rs.distance_km, s.id, s.name, s.name_bn, s.district, s.is_popular
           FROM route_stops rs JOIN stops s ON s.id = rs.stop_id WHERE rs.route_id = ?1 ORDER BY rs.seq`,
        )
        .bind(id),
      db
        .prepare(
          `SELECT t.id, t.bus_name, t.bus_type, t.direction, t.days,
                  (SELECT COALESCE(dep_min, arr_min) FROM trip_stops WHERE trip_id = t.id ORDER BY seq ASC LIMIT 1) AS first_min,
                  (SELECT COALESCE(arr_min, dep_min) FROM trip_stops WHERE trip_id = t.id ORDER BY seq DESC LIMIT 1) AS last_min,
                  (SELECT stop_id FROM trip_stops WHERE trip_id = t.id ORDER BY seq ASC LIMIT 1) AS origin_id,
                  (SELECT stop_id FROM trip_stops WHERE trip_id = t.id ORDER BY seq DESC LIMIT 1) AS destination_id
           FROM trips t WHERE t.route_id = ?1 AND t.is_active = 1
             AND EXISTS (SELECT 1 FROM trip_stops WHERE trip_id = t.id)
           ORDER BY first_min IS NULL, first_min % 1440`,
        )
        .bind(id),
    ]);
    const route = r.results[0] as Record<string, unknown> | undefined;
    if (!route) throw new HttpError(404, 'Route not found');
    return {
      ...route,
      stops: (rs.results as Record<string, unknown>[]).map((x) => ({
        offset_min: x.offset_min,
        distance_km: x.distance_km,
        stop: { id: x.id, name: x.name, name_bn: x.name_bn, district: x.district, is_popular: x.is_popular === 1 },
      })),
      trips: outAll(trips.results as Record<string, unknown>[]),
    };
  }),
);

const FEEDBACK_KINDS = ['timing', 'missing_bus', 'suggestion', 'other'];

publicApi.post('/feedback', async (c) => {
  const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) throw new HttpError(400, 'Invalid JSON body');
  const message = typeof body.message === 'string' ? body.message.trim().slice(0, 2000) : '';
  if (message.length < 3) throw new HttpError(400, 'Message is too short');
  const kind = FEEDBACK_KINDS.includes(body.kind as string) ? (body.kind as string) : 'other';
  const db = c.env.DB;
  // only keep references that actually exist, so a stale app can't cause FK errors
  const tripId = typeof body.trip_id === 'string' ? body.trip_id : null;
  const stopId = typeof body.stop_id === 'string' ? body.stop_id : null;
  const [t, s] = await db.batch([
    db.prepare('SELECT 1 AS ok FROM trips WHERE id = ?1').bind(tripId ?? ''),
    db.prepare('SELECT 1 AS ok FROM stops WHERE id = ?1').bind(stopId ?? ''),
  ]);
  await insertStmt(db, 'feedback', {
    id: uuid(),
    kind,
    trip_id: t.results.length ? tripId : null,
    stop_id: s.results.length ? stopId : null,
    message,
    contact: typeof body.contact === 'string' && body.contact.trim() ? body.contact.trim().slice(0, 200) : null,
  }).run();
  return c.json({ ok: true }, 201);
});
