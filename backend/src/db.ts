export const BUS_TYPES = ['ordinary', 'express', 'superfast', 'ac', 'govt', 'mini', 'night'] as const;

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export const uuid = () => crypto.randomUUID();
export const now = () => new Date().toISOString().replace('T', ' ').slice(0, 19);

type Row = Record<string, unknown>;

const BOOL_COLS = new Set([
  'is_popular', 'is_featured', 'is_active', 'ads_enabled', 'show_banner_home', 'show_banner_results',
  'show_banner_trip', 'show_banner_stop', 'app_open_enabled', 'announcement_active', 'maintenance_mode', 'is_last',
]);

/** Convert a D1 row to API JSON: 0/1 → boolean, days JSON → number[]. */
export function out<T = Row>(row: Row | null): T | null {
  if (!row) return null;
  const o: Row = {};
  for (const [k, v] of Object.entries(row)) {
    if (BOOL_COLS.has(k)) o[k] = v === 1 || v === true;
    else if (k === 'days') o[k] = parseDays(v);
    else o[k] = v;
  }
  return o as T;
}
export const outAll = <T = Row>(rows: Row[]): T[] => rows.map((r) => out<T>(r)!);

export function parseDays(v: unknown): number[] {
  if (Array.isArray(v)) return v.map(Number);
  if (typeof v === 'string') {
    try {
      const a = JSON.parse(v);
      if (Array.isArray(a)) return a.map(Number);
    } catch {}
  }
  return [0, 1, 2, 3, 4, 5, 6];
}

export function normDays(v: unknown): string {
  const arr = Array.isArray(v) ? v : typeof v === 'string' && v.trim() ? v.split('').map(Number) : [0, 1, 2, 3, 4, 5, 6];
  const set = Array.from(new Set(arr.map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))).sort();
  return JSON.stringify(set.length ? set : [0, 1, 2, 3, 4, 5, 6]);
}

/** Field spec for whitelisted, type-checked writes. */
type Kind = 'text' | 'reqtext' | 'int' | 'num' | 'bool' | 'days' | 'bustype' | 'direction';
export type Spec = Record<string, Kind>;

export function pick(body: unknown, spec: Spec, partial: boolean): Row {
  if (!body || typeof body !== 'object') throw new HttpError(400, 'Invalid JSON body');
  const src = body as Row;
  const o: Row = {};
  for (const [k, kind] of Object.entries(spec)) {
    if (!(k in src)) {
      if (!partial && kind === 'reqtext') throw new HttpError(400, `${k} is required`);
      continue;
    }
    const v = src[k];
    switch (kind) {
      case 'reqtext': {
        const s = typeof v === 'string' ? v.trim() : '';
        if (!s) throw new HttpError(400, `${k} is required`);
        o[k] = s.slice(0, 500);
        break;
      }
      case 'text':
        o[k] = v == null || v === '' ? null : String(v).trim().slice(0, 2000) || null;
        break;
      case 'int': {
        if (v == null || v === '') { o[k] = null; break; }
        const n = Number(v);
        if (!Number.isInteger(n)) throw new HttpError(400, `${k} must be an integer`);
        o[k] = n;
        break;
      }
      case 'num': {
        if (v == null || v === '') { o[k] = null; break; }
        const n = Number(v);
        if (!Number.isFinite(n)) throw new HttpError(400, `${k} must be a number`);
        o[k] = n;
        break;
      }
      case 'bool':
        o[k] = v === true || v === 1 || v === '1' || v === 'true' ? 1 : 0;
        break;
      case 'days':
        o[k] = normDays(v);
        break;
      case 'bustype':
        if (!BUS_TYPES.includes(v as (typeof BUS_TYPES)[number])) throw new HttpError(400, `bus_type must be one of ${BUS_TYPES.join(', ')}`);
        o[k] = v;
        break;
      case 'direction':
        if (v !== 'up' && v !== 'down') throw new HttpError(400, 'direction must be up or down');
        o[k] = v;
        break;
    }
  }
  return o;
}

export function insertStmt(db: D1Database, table: string, row: Row): D1PreparedStatement {
  const cols = Object.keys(row);
  return db
    .prepare(`INSERT INTO ${table} (${cols.join(',')}) VALUES (${cols.map((_, i) => `?${i + 1}`).join(',')})`)
    .bind(...cols.map((c) => row[c] ?? null));
}

export function updateStmt(db: D1Database, table: string, id: string | number, row: Row): D1PreparedStatement | null {
  const cols = Object.keys(row);
  if (!cols.length) return null;
  return db
    .prepare(`UPDATE ${table} SET ${cols.map((c, i) => `${c} = ?${i + 1}`).join(', ')} WHERE id = ?${cols.length + 1}`)
    .bind(...cols.map((c) => row[c] ?? null), id);
}

export const bumpVersion = (db: D1Database) =>
  db.prepare(`UPDATE app_config SET data_version = data_version + 1, updated_at = datetime('now') WHERE id = 1`);

/** Map SQLite constraint errors to friendly HTTP errors. */
export function dbError(e: unknown): HttpError {
  const msg = e instanceof Error ? e.message : String(e);
  if (/FOREIGN KEY/i.test(msg)) return new HttpError(409, 'This item is still used elsewhere (or refers to something that does not exist).');
  if (/UNIQUE/i.test(msg)) return new HttpError(409, 'A duplicate already exists (same name/district, or same stop twice on a route).');
  if (/CHECK/i.test(msg)) return new HttpError(400, 'Some values are out of range.');
  return new HttpError(500, msg);
}
