import { Hono } from 'hono';

import { safeEqual, signToken, verifyToken } from './auth';
import {
  BUS_TYPES,
  bumpVersion,
  dbError,
  HttpError,
  insertStmt,
  normDays,
  now,
  out,
  outAll,
  pick,
  updateStmt,
  uuid,
  type Spec,
} from './db';
import type { AppEnv } from './env';

export const adminApi = new Hono<AppEnv>();

const json = async (c: { req: { json: () => Promise<unknown> } }) => {
  try {
    return await c.req.json();
  } catch {
    throw new HttpError(400, 'Invalid JSON body');
  }
};

/** Run statements atomically (D1 batch = one transaction), bumping data_version. */
async function write(db: D1Database, stmts: (D1PreparedStatement | null)[], bump = true) {
  const list = stmts.filter((s): s is D1PreparedStatement => !!s);
  if (bump) list.push(bumpVersion(db));
  try {
    return await db.batch(list);
  } catch (e) {
    throw dbError(e);
  }
}

// ------------------------------------------------------------------ auth
adminApi.post('/login', async (c) => {
  const { ADMIN_EMAIL, ADMIN_PASSWORD, JWT_SECRET } = c.env;
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD || !JWT_SECRET || JWT_SECRET.length < 16)
    throw new HttpError(500, 'Server not configured: set ADMIN_EMAIL, ADMIN_PASSWORD and JWT_SECRET secrets.');
  const body = (await json(c)) as { email?: string; password?: string };
  const emailOk = await safeEqual(String(body.email ?? '').trim().toLowerCase(), ADMIN_EMAIL.trim().toLowerCase());
  const passOk = await safeEqual(String(body.password ?? ''), ADMIN_PASSWORD);
  if (!emailOk || !passOk) {
    await new Promise((r) => setTimeout(r, 600)); // slow down guessing
    throw new HttpError(401, 'Wrong email or password');
  }
  return c.json({ token: await signToken(JWT_SECRET, ADMIN_EMAIL), email: ADMIN_EMAIL });
});

adminApi.use('*', async (c, next) => {
  if (c.req.path.endsWith('/admin/login')) return next();
  const h = c.req.header('authorization') ?? '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : '';
  const sub = token && c.env.JWT_SECRET ? await verifyToken(c.env.JWT_SECRET, token) : null;
  if (!sub) throw new HttpError(401, 'Not signed in');
  c.set('admin', sub);
  await next();
});

adminApi.get('/me', (c) => c.json({ email: c.get('admin') }));

adminApi.get('/stats', async (c) => {
  const db = c.env.DB;
  const rs = await db.batch([
    db.prepare('SELECT COUNT(*) AS n FROM stops'),
    db.prepare('SELECT COUNT(*) AS n FROM routes'),
    db.prepare('SELECT COUNT(*) AS n FROM trips'),
    db.prepare("SELECT COUNT(*) AS n FROM feedback WHERE status = 'new'"),
    db.prepare('SELECT data_version FROM app_config WHERE id = 1'),
  ]);
  const n = (i: number) => Number((rs[i].results[0] as { n: number } | undefined)?.n ?? 0);
  return c.json({
    stops: n(0),
    routes: n(1),
    trips: n(2),
    new_feedback: n(3),
    data_version: Number((rs[4].results[0] as { data_version: number } | undefined)?.data_version ?? 0),
  });
});

adminApi.post('/bump-version', async (c) => {
  await write(c.env.DB, []);
  return c.json({ ok: true });
});

// ------------------------------------------------------------------ stops
const STOP: Spec = { name: 'reqtext', name_bn: 'text', district: 'text', pincode: 'text', lat: 'num', lng: 'num', is_popular: 'bool' };

adminApi.get('/stops', async (c) => {
  const q = (c.req.query('q') ?? '').trim().toLowerCase();
  const limit = Math.min(Math.max(Number(c.req.query('limit') ?? 50) || 50, 1), 5000);
  const page = Math.max(Number(c.req.query('page') ?? 1) || 1, 1);
  const like = `%${q}%`;
  const where = q ? 'WHERE lower(name) LIKE ?1 OR name_bn LIKE ?1 OR lower(coalesce(district, \'\')) LIKE ?1 OR coalesce(pincode, \'\') LIKE ?1' : '';
  const db = c.env.DB;
  const bind = (s: D1PreparedStatement) => (q ? s.bind(like) : s);
  const [rows, total] = await db.batch([
    bind(db.prepare(`SELECT * FROM stops ${where} ORDER BY name LIMIT ${limit} OFFSET ${(page - 1) * limit}`)),
    bind(db.prepare(`SELECT COUNT(*) AS n FROM stops ${where}`)),
  ]);
  return c.json({ rows: outAll(rows.results as Record<string, unknown>[]), total: (total.results[0] as { n: number }).n });
});

adminApi.post('/stops', async (c) => {
  const row = { id: uuid(), ...pick(await json(c), STOP, false) };
  await write(c.env.DB, [insertStmt(c.env.DB, 'stops', row)]);
  return c.json(out(await c.env.DB.prepare('SELECT * FROM stops WHERE id = ?1').bind(row.id).first()), 201);
});

adminApi.patch('/stops/:id', async (c) => {
  const id = c.req.param('id');
  const row = pick(await json(c), STOP, true);
  await write(c.env.DB, [updateStmt(c.env.DB, 'stops', id, { ...row, updated_at: now() })]);
  const r = await c.env.DB.prepare('SELECT * FROM stops WHERE id = ?1').bind(id).first();
  if (!r) throw new HttpError(404, 'Stop not found');
  return c.json(out(r));
});

adminApi.delete('/stops/:id', async (c) => {
  await write(c.env.DB, [c.env.DB.prepare('DELETE FROM stops WHERE id = ?1').bind(c.req.param('id'))]);
  return c.json({ ok: true });
});

// ------------------------------------------------------------------ routes
const ROUTE: Spec = { code: 'text', name: 'reqtext', name_bn: 'text', description: 'text', is_featured: 'bool', is_active: 'bool' };

adminApi.get('/routes', async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT r.*,
            (SELECT COUNT(*) FROM route_stops WHERE route_id = r.id) AS stop_count,
            (SELECT COUNT(*) FROM trips WHERE route_id = r.id) AS trip_count,
            (SELECT s.name FROM route_stops rs JOIN stops s ON s.id = rs.stop_id WHERE rs.route_id = r.id ORDER BY rs.seq ASC LIMIT 1) AS first_stop,
            (SELECT s.name FROM route_stops rs JOIN stops s ON s.id = rs.stop_id WHERE rs.route_id = r.id ORDER BY rs.seq DESC LIMIT 1) AS last_stop,
            (SELECT group_concat(x.label, ' · ') FROM (
               SELECT s.name || COALESCE(' ' || s.name_bn, '') AS label FROM route_stops rs JOIN stops s ON s.id = rs.stop_id
               WHERE rs.route_id = r.id ORDER BY rs.seq) x) AS stop_names
     FROM routes r ORDER BY r.name`,
  ).all();
  return c.json(outAll(results));
});

async function routeDetail(db: D1Database, id: string) {
  const [r, s] = await db.batch([
    db.prepare('SELECT * FROM routes WHERE id = ?1').bind(id),
    db
      .prepare(
        `SELECT rs.seq, rs.stop_id, rs.offset_min, rs.distance_km,
                s.id, s.name, s.name_bn, s.district, s.pincode, s.lat, s.lng, s.is_popular
         FROM route_stops rs JOIN stops s ON s.id = rs.stop_id WHERE rs.route_id = ?1 ORDER BY rs.seq`,
      )
      .bind(id),
  ]);
  const route = out(r.results[0] as Record<string, unknown> | undefined ?? null);
  if (!route) throw new HttpError(404, 'Route not found');
  return {
    route,
    stops: (s.results as Record<string, unknown>[]).map((x) => ({
      seq: x.seq,
      stop_id: x.stop_id,
      offset_min: x.offset_min,
      distance_km: x.distance_km,
      stop: out({ id: x.id, name: x.name, name_bn: x.name_bn, district: x.district, pincode: x.pincode, lat: x.lat, lng: x.lng, is_popular: x.is_popular }),
    })),
  };
}

adminApi.get('/routes/:id', async (c) => c.json(await routeDetail(c.env.DB, c.req.param('id'))));

adminApi.post('/routes', async (c) => {
  const row = { id: uuid(), ...pick(await json(c), ROUTE, false) };
  await write(c.env.DB, [insertStmt(c.env.DB, 'routes', row)]);
  return c.json(out(await c.env.DB.prepare('SELECT * FROM routes WHERE id = ?1').bind(row.id).first()), 201);
});

adminApi.patch('/routes/:id', async (c) => {
  const id = c.req.param('id');
  const row = pick(await json(c), ROUTE, true);
  await write(c.env.DB, [updateStmt(c.env.DB, 'routes', id, { ...row, updated_at: now() })]);
  const r = await c.env.DB.prepare('SELECT * FROM routes WHERE id = ?1').bind(id).first();
  if (!r) throw new HttpError(404, 'Route not found');
  return c.json(out(r));
});

adminApi.delete('/routes/:id', async (c) => {
  await write(c.env.DB, [c.env.DB.prepare('DELETE FROM routes WHERE id = ?1').bind(c.req.param('id'))]);
  return c.json({ ok: true });
});

/** Atomically replace a route's ordered stop list. Body: { rows: [{stop_id, offset_min, distance_km}] } */
adminApi.put('/routes/:id/stops', async (c) => {
  const id = c.req.param('id');
  const body = (await json(c)) as { rows?: { stop_id?: string; offset_min?: number; distance_km?: number | null }[] };
  const rows = Array.isArray(body.rows) ? body.rows : [];
  const seen = new Set<string>();
  rows.forEach((r, i) => {
    if (!r.stop_id) throw new HttpError(400, `Row ${i + 1}: stop_id is required`);
    if (seen.has(r.stop_id)) throw new HttpError(400, `Row ${i + 1}: the same stop appears twice`);
    seen.add(r.stop_id);
    if (!Number.isInteger(Number(r.offset_min ?? 0)) || Number(r.offset_min ?? 0) < 0)
      throw new HttpError(400, `Row ${i + 1}: offset must be a whole number ≥ 0`);
  });
  const db = c.env.DB;
  if (!(await db.prepare('SELECT 1 FROM routes WHERE id = ?1').bind(id).first())) throw new HttpError(404, 'Route not found');
  await write(db, [
    db.prepare('DELETE FROM route_stops WHERE route_id = ?1').bind(id),
    ...rows.map((r, i) =>
      insertStmt(db, 'route_stops', {
        id: uuid(),
        route_id: id,
        stop_id: r.stop_id,
        seq: i + 1,
        offset_min: Number(r.offset_min ?? 0),
        distance_km: r.distance_km == null || (r.distance_km as unknown) === '' ? null : Number(r.distance_km),
      }),
    ),
    db.prepare('UPDATE routes SET updated_at = ?1 WHERE id = ?2').bind(now(), id),
  ]);
  return c.json(await routeDetail(db, id));
});

// ------------------------------------------------------------------ trips
const TRIP: Spec = {
  route_id: 'reqtext', bus_name: 'text', bus_number: 'text', operator: 'text', bus_type: 'bustype',
  direction: 'direction', days: 'days', fare: 'num', contact_phone: 'text', notes: 'text', is_active: 'bool', source: 'text',
};

adminApi.get('/trips', async (c) => {
  const routeId = c.req.query('route_id');
  const q = (c.req.query('q') ?? '').trim().toLowerCase().slice(0, 60);
  const SEARCH = `WHERE lower(coalesce(t.bus_name, '')) LIKE ?1 OR lower(coalesce(t.operator, '')) LIKE ?1 OR lower(r.name) LIKE ?1
      OR coalesce(t.contact_phone, '') LIKE ?1
      OR replace(replace(replace(lower(coalesce(t.bus_number, '')), ' ', ''), '-', ''), '/', '') LIKE ?2
      OR EXISTS (SELECT 1 FROM trip_stops x JOIN stops s ON s.id = x.stop_id WHERE x.trip_id = t.id AND (lower(s.name) LIKE ?1 OR s.name_bn LIKE ?1))`;
  const db = c.env.DB;
  const sql = `SELECT t.*, r.name AS route_name,
      (SELECT COUNT(*) FROM trip_stops WHERE trip_id = t.id) AS stop_count,
      (SELECT COALESCE(dep_min, arr_min) FROM trip_stops WHERE trip_id = t.id ORDER BY seq ASC LIMIT 1) AS first_min,
      (SELECT COALESCE(arr_min, dep_min) FROM trip_stops WHERE trip_id = t.id ORDER BY seq DESC LIMIT 1) AS last_min,
      (SELECT s.name FROM trip_stops x JOIN stops s ON s.id = x.stop_id WHERE x.trip_id = t.id ORDER BY x.seq ASC LIMIT 1) AS origin_name,
      (SELECT s.name FROM trip_stops x JOIN stops s ON s.id = x.stop_id WHERE x.trip_id = t.id ORDER BY x.seq DESC LIMIT 1) AS destination_name
    FROM trips t JOIN routes r ON r.id = t.route_id
    ${routeId ? 'WHERE t.route_id = ?1' : q ? SEARCH : ''}
    ORDER BY ${q ? 't.bus_name IS NULL, lower(t.bus_name), ' : ''}r.name, t.direction, first_min IS NULL, first_min % 1440
    ${q && !routeId ? 'LIMIT 300' : ''}`;
  // ?q= finds buses anywhere: by bus name, vehicle number (spaces and dashes ignored), operator, phone,
  // route name, or the name of any stop the bus calls at
  const stmt = routeId ? db.prepare(sql).bind(routeId) : q ? db.prepare(sql).bind(`%${q}%`, `%${q.replace(/[\s\-\/]/g, '')}%`) : db.prepare(sql);
  return c.json(outAll((await stmt.all()).results));
});

async function tripDetail(db: D1Database, id: string) {
  const [t, s] = await db.batch([
    db.prepare('SELECT t.*, r.name AS route_name FROM trips t JOIN routes r ON r.id = t.route_id WHERE t.id = ?1').bind(id),
    db
      .prepare(
        `SELECT ts.seq, ts.stop_id, ts.arr_min, ts.dep_min, s.id, s.name, s.name_bn, s.district, s.pincode, s.lat, s.lng, s.is_popular
         FROM trip_stops ts JOIN stops s ON s.id = ts.stop_id WHERE ts.trip_id = ?1 ORDER BY ts.seq`,
      )
      .bind(id),
  ]);
  const trip = out(t.results[0] as Record<string, unknown> | undefined ?? null);
  if (!trip) throw new HttpError(404, 'Trip not found');
  return {
    trip,
    stops: (s.results as Record<string, unknown>[]).map((x) => ({
      seq: x.seq,
      stop_id: x.stop_id,
      arr_min: x.arr_min,
      dep_min: x.dep_min,
      stop: out({ id: x.id, name: x.name, name_bn: x.name_bn, district: x.district, pincode: x.pincode, lat: x.lat, lng: x.lng, is_popular: x.is_popular }),
    })),
  };
}

adminApi.get('/trips/:id', async (c) => c.json(await tripDetail(c.env.DB, c.req.param('id'))));

adminApi.post('/trips', async (c) => {
  const row = { id: uuid(), ...pick(await json(c), TRIP, false) };
  await write(c.env.DB, [insertStmt(c.env.DB, 'trips', row)]);
  return c.json((await tripDetail(c.env.DB, row.id)).trip, 201);
});

adminApi.patch('/trips/:id', async (c) => {
  const id = c.req.param('id');
  const row = pick(await json(c), TRIP, true);
  await write(c.env.DB, [updateStmt(c.env.DB, 'trips', id, { ...row, updated_at: now() })]);
  return c.json((await tripDetail(c.env.DB, id)).trip);
});

/** One line per bus (its trips grouped by bus name), for the "fill in vehicle numbers and phones" sheet. */
adminApi.get('/bus-sheet', async (c) => {
  const rs = await c.env.DB.prepare(
    `SELECT t.bus_name AS bus_name, COUNT(*) AS trips, MAX(t.operator) AS operator,
            MAX(t.bus_number) AS bus_number, MAX(t.contact_phone) AS contact_phone, MAX(t.fare) AS fare,
            (SELECT GROUP_CONCAT(name, ' | ') FROM (SELECT DISTINCT r.name AS name FROM trips x JOIN routes r ON r.id = x.route_id
               WHERE lower(trim(x.bus_name)) = lower(trim(t.bus_name)) LIMIT 4)) AS routes
     FROM trips t WHERE t.bus_name IS NOT NULL AND trim(t.bus_name) <> ''
     GROUP BY lower(trim(t.bus_name)) ORDER BY lower(trim(t.bus_name))`,
  ).all();
  return c.json(rs.results);
});

interface BusDetailRow {
  bus_name?: string;
  bus_number?: string | null;
  contact_phone?: string | null;
  fare?: number | null;
}

/**
 * Set the vehicle number, contact phone and/or fare of buses, by bus name: each row updates every trip
 * of that bus. An empty cell leaves that field as it is (nothing is ever wiped). All-or-nothing.
 */
adminApi.post('/bus-details', async (c) => {
  const body = (await json(c)) as { rows?: BusDetailRow[] };
  const rows = Array.isArray(body.rows) ? body.rows : [];
  if (!rows.length) throw new HttpError(400, 'No rows');
  if (rows.length > 5000) throw new HttpError(400, 'Too many rows (max 5,000)');
  const db = c.env.DB;
  const known = new Map<string, number>(
    ((await db.prepare(`SELECT lower(trim(bus_name)) AS k, COUNT(*) AS n FROM trips WHERE bus_name IS NOT NULL GROUP BY k`).all()).results as { k: string; n: number }[]).map((r) => [r.k, r.n]),
  );
  const stmts: D1PreparedStatement[] = [];
  const unmatched: string[] = [];
  let buses = 0;
  let trips = 0;
  rows.forEach((r, i) => {
    const name = String(r.bus_name ?? '').trim();
    if (!name) throw new HttpError(400, `Row ${i + 1}: bus_name is required`);
    const number = String(r.bus_number ?? '').trim().toUpperCase();
    const phone = String(r.contact_phone ?? '').trim();
    const fare = r.fare == null || (r.fare as unknown) === '' ? null : Number(r.fare);
    if (number.length > 20) throw new HttpError(400, `Row ${i + 1}: the vehicle number is too long`);
    if (phone && !/^\+?[\d ]{8,15}$/.test(phone)) throw new HttpError(400, `Row ${i + 1}: "${phone}" is not a phone number`);
    if (fare !== null && !(fare >= 0)) throw new HttpError(400, `Row ${i + 1}: invalid fare`);
    if (!number && !phone && fare === null) return;
    const n = known.get(name.toLowerCase());
    if (!n) return void unmatched.push(name);
    buses++;
    trips += n;
    stmts.push(
      db
        .prepare(
          `UPDATE trips SET bus_number = COALESCE(?2, bus_number), contact_phone = COALESCE(?3, contact_phone), fare = COALESCE(?4, fare), updated_at = ?5
           WHERE lower(trim(bus_name)) = ?1`,
        )
        .bind(name.toLowerCase(), number || null, phone || null, fare, now()),
    );
  });
  if (stmts.length) await write(db, stmts);
  return c.json({ ok: true, buses_updated: buses, trips_updated: trips, unmatched });
});

adminApi.delete('/trips/:id', async (c) => {
  await write(c.env.DB, [c.env.DB.prepare('DELETE FROM trips WHERE id = ?1').bind(c.req.param('id'))]);
  return c.json({ ok: true });
});

type TimeRow = { stop_id?: string; arr_min?: number | null; dep_min?: number | null };

function tripStopStmts(db: D1Database, tripId: string, rows: TimeRow[]) {
  return rows.map((r, i) => {
    const arr = r.arr_min == null || (r.arr_min as unknown) === '' ? null : Number(r.arr_min);
    const dep = r.dep_min == null || (r.dep_min as unknown) === '' ? null : Number(r.dep_min);
    if (!r.stop_id) throw new HttpError(400, `Row ${i + 1}: stop_id is required`);
    for (const v of [arr, dep]) if (v != null && (!Number.isInteger(v) || v < 0 || v > 4320)) throw new HttpError(400, `Row ${i + 1}: invalid time`);
    return insertStmt(db, 'trip_stops', { trip_id: tripId, seq: i + 1, stop_id: r.stop_id, arr_min: arr, dep_min: dep });
  });
}

/** Atomically replace a trip's timings. Body: { rows: [{stop_id, arr_min, dep_min}] } in travel order. */
adminApi.put('/trips/:id/stops', async (c) => {
  const id = c.req.param('id');
  const body = (await json(c)) as { rows?: TimeRow[] };
  const db = c.env.DB;
  if (!(await db.prepare('SELECT 1 FROM trips WHERE id = ?1').bind(id).first())) throw new HttpError(404, 'Trip not found');
  await write(db, [
    db.prepare('DELETE FROM trip_stops WHERE trip_id = ?1').bind(id),
    ...tripStopStmts(db, id, Array.isArray(body.rows) ? body.rows : []),
    db.prepare('UPDATE trips SET updated_at = ?1 WHERE id = ?2').bind(now(), id),
  ]);
  return c.json(await tripDetail(db, id));
});

/** Auto-fill times from the route's offsets. Body: { start_min, reverse } */
adminApi.post('/trips/:id/generate', async (c) => {
  const id = c.req.param('id');
  const body = (await json(c)) as { start_min?: number; reverse?: boolean };
  const start = Number(body.start_min);
  if (!Number.isInteger(start) || start < 0 || start >= 2880) throw new HttpError(400, 'start_min must be minutes after midnight');
  const db = c.env.DB;
  const trip = await db.prepare('SELECT route_id FROM trips WHERE id = ?1').bind(id).first<{ route_id: string }>();
  if (!trip) throw new HttpError(404, 'Trip not found');
  const { results } = await db
    .prepare('SELECT stop_id, offset_min FROM route_stops WHERE route_id = ?1 ORDER BY seq')
    .bind(trip.route_id)
    .all<{ stop_id: string; offset_min: number }>();
  if (!results.length) throw new HttpError(400, 'This route has no stops yet — add stops to the route first.');
  const total = Math.max(...results.map((r) => r.offset_min));
  const ordered = body.reverse ? [...results].reverse() : results;
  const rows = ordered.map((r) => {
    const m = start + (body.reverse ? total - r.offset_min : r.offset_min);
    return { stop_id: r.stop_id, arr_min: m, dep_min: m };
  });
  await write(db, [
    db.prepare('DELETE FROM trip_stops WHERE trip_id = ?1').bind(id),
    ...tripStopStmts(db, id, rows),
    db.prepare('UPDATE trips SET direction = ?1, updated_at = ?2 WHERE id = ?3').bind(body.reverse ? 'down' : 'up', now(), id),
  ]);
  return c.json(await tripDetail(db, id));
});

/** Copy a trip with all times shifted. Body: { shift_min } (can be negative) */
adminApi.post('/trips/:id/duplicate', async (c) => {
  const id = c.req.param('id');
  const body = (await json(c)) as { shift_min?: number };
  const shift = Number(body.shift_min ?? 0);
  if (!Number.isInteger(shift)) throw new HttpError(400, 'shift_min must be a whole number');
  const db = c.env.DB;
  const src = await tripDetail(db, id);
  const t = src.trip as Record<string, unknown>;
  const newId = uuid();
  // Shift every time by the same amount, then move the whole trip by whole days so
  // the first stop lands in 0–1439. This keeps overnight trips in order.
  const firstStop = src.stops[0];
  const first = firstStop ? Number(firstStop.dep_min ?? firstStop.arr_min ?? 0) + shift : 0;
  const dayFix = -Math.floor(first / 1440) * 1440;
  const norm = (v: unknown) => (v == null ? null : Number(v) + shift + dayFix);
  await write(db, [
    insertStmt(db, 'trips', {
      id: newId, route_id: t.route_id, bus_name: t.bus_name, bus_number: t.bus_number, operator: t.operator,
      bus_type: t.bus_type, direction: t.direction, days: normDays(t.days), fare: t.fare,
      contact_phone: t.contact_phone, notes: t.notes, is_active: t.is_active ? 1 : 0,
    }),
    ...tripStopStmts(db, newId, src.stops.map((s) => ({ stop_id: s.stop_id as string, arr_min: norm(s.arr_min), dep_min: norm(s.dep_min) }))),
  ]);
  return c.json((await tripDetail(db, newId)).trip, 201);
});

// ------------------------------------------------------------------ config
const CONFIG: Spec = {
  ads_enabled: 'bool', admob_android_app_id: 'text', admob_ios_app_id: 'text',
  banner_android: 'text', interstitial_android: 'text', app_open_android: 'text', rewarded_android: 'text',
  banner_ios: 'text', interstitial_ios: 'text', app_open_ios: 'text', rewarded_ios: 'text',
  show_banner_home: 'bool', show_banner_results: 'bool', show_banner_trip: 'bool', show_banner_stop: 'bool',
  interstitial_every_n: 'int', interstitial_min_gap_sec: 'int', app_open_enabled: 'bool',
  announcement_active: 'bool', announcement: 'text', announcement_bn: 'text',
  min_version_code: 'int', latest_version_code: 'int', update_url: 'text',
  maintenance_mode: 'bool', maintenance_message: 'text',
  privacy_url: 'text', terms_url: 'text', contact_email: 'text', share_text: 'text',
};

adminApi.get('/config', async (c) => c.json(out(await c.env.DB.prepare('SELECT * FROM app_config WHERE id = 1').first())));

adminApi.patch('/config', async (c) => {
  const row = pick(await json(c), CONFIG, true);
  for (const k of ['interstitial_every_n', 'min_version_code', 'latest_version_code'] as const)
    if (k in row && (row[k] == null || Number(row[k]) < 1)) throw new HttpError(400, `${k} must be at least 1`);
  if ('interstitial_min_gap_sec' in row && (row.interstitial_min_gap_sec == null || Number(row.interstitial_min_gap_sec) < 0))
    throw new HttpError(400, 'interstitial_min_gap_sec must be 0 or more');
  await write(c.env.DB, [updateStmt(c.env.DB, 'app_config', 1, { ...row, updated_at: now() })], false);
  return c.json(out(await c.env.DB.prepare('SELECT * FROM app_config WHERE id = 1').first()));
});

// ------------------------------------------------------------------ feedback
adminApi.get('/feedback', async (c) => {
  const status = c.req.query('status');
  const sql = `SELECT f.*, t.bus_name AS trip_bus_name, r.name AS trip_route_name, s.name AS stop_name, s.district AS stop_district
    FROM feedback f
    LEFT JOIN trips t ON t.id = f.trip_id LEFT JOIN routes r ON r.id = t.route_id
    LEFT JOIN stops s ON s.id = f.stop_id
    ${status ? 'WHERE f.status = ?1' : ''} ORDER BY f.created_at DESC LIMIT 500`;
  const stmt = status ? c.env.DB.prepare(sql).bind(status) : c.env.DB.prepare(sql);
  return c.json(outAll((await stmt.all()).results));
});

adminApi.patch('/feedback/:id', async (c) => {
  const { status } = (await json(c)) as { status?: string };
  if (!['new', 'seen', 'resolved'].includes(status ?? '')) throw new HttpError(400, 'Invalid status');
  await write(c.env.DB, [c.env.DB.prepare('UPDATE feedback SET status = ?1 WHERE id = ?2').bind(status, c.req.param('id'))], false);
  return c.json({ ok: true });
});

adminApi.delete('/feedback/:id', async (c) => {
  await write(c.env.DB, [c.env.DB.prepare('DELETE FROM feedback WHERE id = ?1').bind(c.req.param('id'))], false);
  return c.json({ ok: true });
});

// ------------------------------------------------------------------ bulk import
interface ImportRow {
  trip_key: string;
  route_name: string;
  bus_name?: string | null;
  bus_type?: string | null;
  operator?: string | null;
  direction?: string | null;
  days?: number[] | string | null;
  stop_name: string;
  stop_name_bn?: string | null;
  district?: string | null;
  pincode?: string | null;
  /** minutes after midnight; null/omitted = time not known for this stop */
  time_min?: number | null;
  /** when the bus leaves this stop, if it halts there; defaults to time_min */
  dep_min?: number | null;
  // details of the bus itself, read from the trip's first row
  bus_number?: string | null;
  fare?: number | null;
  contact_phone?: string | null;
  source?: string | null;
}

/**
 * Import a whole timetable in ONE transaction (all-or-nothing).
 * Body: { rows: ImportRow[] } — one row per trip-stop, in travel order per trip_key.
 */
adminApi.post('/import', async (c) => {
  const body = (await json(c)) as { rows?: ImportRow[] };
  const rows = Array.isArray(body.rows) ? body.rows : [];
  if (!rows.length) throw new HttpError(400, 'No rows to import');
  if (rows.length > 20000) throw new HttpError(400, 'Too many rows in one import (max 20,000). Split the file.');

  const db = c.env.DB;
  const lc = (s: string | null | undefined) => (s ?? '').trim().toLowerCase();
  const [stopsRes, routesRes, rsRes] = await db.batch([
    db.prepare('SELECT id, name, district, pincode FROM stops'),
    db.prepare('SELECT id, name FROM routes'),
    db.prepare('SELECT DISTINCT route_id FROM route_stops'),
  ]);
  const stopKey = (n: string, d: string | null | undefined) => `${lc(n)}|${lc(d)}`;
  const stopRows = stopsRes.results as { id: string; name: string; district: string | null; pincode: string | null }[];
  // same name + district can exist twice with different PIN codes: the first one is the default match
  const stopIds = new Map<string, string>();
  for (const s of stopRows) if (!stopIds.has(stopKey(s.name, s.district))) stopIds.set(stopKey(s.name, s.district), s.id);
  const pinKey = (n: string, d: string | null | undefined, p: string | null | undefined) => `${stopKey(n, d)}|${(p ?? '').trim()}`;
  const pinOf = new Map(stopRows.map((s) => [s.id, s.pincode]));
  const stopIdsByPin = new Map(stopRows.filter((s) => s.pincode).map((s) => [pinKey(s.name, s.district, s.pincode), s.id]));
  const routeIds = new Map((routesRes.results as { id: string; name: string }[]).map((r) => [lc(r.name), r.id]));
  const routesWithStops = new Set((rsRes.results as { route_id: string }[]).map((r) => r.route_id));

  const stmts: D1PreparedStatement[] = [];
  const summary = { stops_created: 0, routes_created: 0, route_stop_lists_created: 0, trips_created: 0, trip_stops_created: 0 };

  // group rows by trip_key, keeping file order
  const trips = new Map<string, ImportRow[]>();
  rows.forEach((r, i) => {
    if (!r || !String(r.trip_key ?? '').trim()) throw new HttpError(400, `Row ${i + 1}: trip_key is required`);
    if (!String(r.route_name ?? '').trim()) throw new HttpError(400, `Row ${i + 1}: route_name is required`);
    if (!String(r.stop_name ?? '').trim()) throw new HttpError(400, `Row ${i + 1}: stop_name is required`);
    if (r.time_min != null && (!Number.isInteger(r.time_min) || r.time_min < 0 || r.time_min > 4320)) throw new HttpError(400, `Row ${i + 1}: invalid time`);
    if (r.dep_min != null && (!Number.isInteger(r.dep_min) || r.time_min == null || r.dep_min < r.time_min || r.dep_min > 4320)) throw new HttpError(400, `Row ${i + 1}: the leaving time must not be before the arrival time`);
    if (r.fare != null && (typeof r.fare !== 'number' || !Number.isFinite(r.fare) || r.fare < 0)) throw new HttpError(400, `Row ${i + 1}: invalid fare`);
    if (r.bus_type && !BUS_TYPES.includes(r.bus_type as (typeof BUS_TYPES)[number])) throw new HttpError(400, `Row ${i + 1}: invalid bus_type`);
    const k = String(r.trip_key).trim();
    trips.set(k, [...(trips.get(k) ?? []), r]);
  });

  const ensureStop = (r: ImportRow) => {
    const key = stopKey(r.stop_name, r.district);
    const pin = r.pincode?.trim() || null;
    const pk = pin ? pinKey(r.stop_name, r.district, pin) : null;
    // a PIN code names one exact stop; without it (or when no stop has that PIN) match on name + district
    let id = pk ? stopIdsByPin.get(pk) : undefined;
    if (!id) {
      const cand = stopIds.get(key);
      const candPin = cand ? pinOf.get(cand) : null;
      if (cand && !(pin && candPin && candPin !== pin)) id = cand;
    }
    if (!id) {
      id = uuid();
      if (!stopIds.has(key)) stopIds.set(key, id);
      if (pk) stopIdsByPin.set(pk, id);
      pinOf.set(id, pin);
      stmts.push(insertStmt(db, 'stops', { id, name: r.stop_name.trim(), name_bn: r.stop_name_bn?.trim() || null, district: r.district?.trim() || null, pincode: pin }));
      summary.stops_created++;
    }
    return id;
  };

  for (const [key, list] of trips) {
    const first = list[0];
    const seen = new Set<string>();
    const stopIdsForTrip = list.map((r) => {
      const id = ensureStop(r);
      if (seen.has(id)) throw new HttpError(400, `Trip "${key}": stop "${r.stop_name}" appears twice`);
      seen.add(id);
      return id;
    });

    let routeId = routeIds.get(lc(first.route_name));
    if (!routeId) {
      routeId = uuid();
      routeIds.set(lc(first.route_name), routeId);
      stmts.push(insertStmt(db, 'routes', { id: routeId, name: first.route_name.trim() }));
      summary.routes_created++;
    }
    const direction = first.direction === 'down' ? 'down' : 'up';
    if (!routesWithStops.has(routeId)) {
      // build the route's stop list from this trip (in "up" order)
      const ordered = direction === 'down' ? [...list].reverse() : list;
      const ids = direction === 'down' ? [...stopIdsForTrip].reverse() : stopIdsForTrip;
      const firstT = list[0].time_min;
      const lastT = list[list.length - 1].time_min;
      ordered.forEach((r, i) => {
        // minutes from the route's first ("up") stop; 0 when the times aren't known
        const off =
          r.time_min == null || firstT == null || lastT == null
            ? 0
            : direction === 'down' ? lastT - r.time_min : r.time_min - firstT;
        stmts.push(insertStmt(db, 'route_stops', { id: uuid(), route_id: routeId, stop_id: ids[i], seq: i + 1, offset_min: Math.max(0, off), distance_km: null }));
      });
      routesWithStops.add(routeId);
      summary.route_stop_lists_created++;
    }

    const tripId = uuid();
    stmts.push(
      insertStmt(db, 'trips', {
        id: tripId, route_id: routeId, bus_name: first.bus_name?.trim() || null, operator: first.operator?.trim() || null,
        bus_type: first.bus_type || 'ordinary', direction, days: normDays(first.days),
        bus_number: first.bus_number?.trim() || null, fare: first.fare ?? null, contact_phone: first.contact_phone?.trim() || null,
        source: first.source?.trim() || null,
      }),
    );
    summary.trips_created++;
    list.forEach((r, i) => {
      stmts.push(insertStmt(db, 'trip_stops', { trip_id: tripId, seq: i + 1, stop_id: stopIdsForTrip[i], arr_min: r.time_min ?? null, dep_min: r.dep_min ?? r.time_min ?? null }));
      summary.trip_stops_created++;
    });
  }

  await write(db, stmts);
  return c.json({ ok: true, ...summary });
});
