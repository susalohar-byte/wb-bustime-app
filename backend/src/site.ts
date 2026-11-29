/**
 * Server-rendered, search-engine friendly pages for the public website:
 *   /bus/<from>-to-<to>   buses between two stops   (e.g. /bus/bankura-to-sarenga)
 *   /bus-stop/<stop>      every bus passing a stop
 *   /bus-route/<route>    a route's stops and buses
 *   /sitemap.xml, /robots.txt
 * The interactive web app (Expo build) is served at / and these pages link into it.
 */
import { Hono, type Context } from 'hono';

import { parseDays } from './db';
import type { AppEnv } from './env';

/** Change this when the app name is final. */
export const SITE_NAME = 'WB BusTime';
const SITE_NAME_BN = 'WB BusTime';

export const site = new Hono<AppEnv>();

// ------------------------------------------------------------------ helpers
export function slugify(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

function fmt(min: number | null | undefined): string {
  if (min == null) return '–';
  const m = ((min % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60);
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}
function dur(mins: number | null): string {
  if (mins == null || !Number.isFinite(mins) || mins < 0) return '';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h ? (m ? `${h}h ${m}m` : `${h}h`) : `${m}m`;
}
const DAY_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const daysLabel = (d: unknown) => {
  const a = parseDays(d);
  return a.length === 7 ? 'Daily' : a.map((x) => DAY_EN[x]).join(', ');
};
const TYPE: Record<string, string> = {
  ordinary: 'Local', express: 'Express', superfast: 'Superfast', ac: 'AC', govt: 'Govt', mini: 'Mini', night: 'Night',
};

interface StopRow {
  id: string;
  name: string;
  name_bn: string | null;
  district: string | null;
}
interface Index {
  version: number;
  stops: StopRow[];
  bySlug: Map<string, StopRow>;
  slugOf: Map<string, string>;
  routes: { id: string; name: string; name_bn: string | null; slug: string }[];
}

let memo: Index | null = null;

/** Stop/route slug lookup, rebuilt whenever the admin changes data (data_version). */
async function index(db: D1Database): Promise<Index> {
  const v = await db.prepare('SELECT data_version AS v FROM app_config WHERE id = 1').first<{ v: number }>();
  const version = v?.v ?? 0;
  if (memo && memo.version === version) return memo;
  const [s, r] = await db.batch([
    db.prepare('SELECT id, name, name_bn, district FROM stops ORDER BY name'),
    db.prepare('SELECT id, name, name_bn, code FROM routes WHERE is_active = 1 ORDER BY name'),
  ]);
  const stops = s.results as unknown as StopRow[];
  const count = new Map<string, number>();
  for (const st of stops) count.set(slugify(st.name), (count.get(slugify(st.name)) ?? 0) + 1);
  const bySlug = new Map<string, StopRow>();
  const slugOf = new Map<string, string>();
  for (const st of stops) {
    let slug = slugify(st.name) || st.id.slice(0, 8);
    if ((count.get(slugify(st.name)) ?? 0) > 1 && st.district) slug = `${slug}-${slugify(st.district)}`;
    if (bySlug.has(slug)) slug = `${slug}-${st.id.slice(0, 6)}`;
    bySlug.set(slug, st);
    slugOf.set(st.id, slug);
  }
  const used = new Set<string>();
  const routes = (r.results as { id: string; name: string; name_bn: string | null; code: string | null }[]).map((x) => {
    let slug = slugify(x.name) || x.id.slice(0, 8);
    if (used.has(slug)) slug = `${slug}-${slugify(x.code ?? '') || x.id.slice(0, 6)}`;
    used.add(slug);
    return { id: x.id, name: x.name, name_bn: x.name_bn, slug };
  });
  memo = { version, stops, bySlug, slugOf, routes };
  return memo;
}

function stopLabel(s: StopRow) {
  return s.name_bn ? `${s.name} (${s.name_bn})` : s.name;
}

function page(c: Context<AppEnv>, opts: { title: string; description: string; path: string; body: string; status?: number }) {
  const origin = new URL(c.req.url).origin;
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(opts.title)}</title>
<meta name="description" content="${esc(opts.description)}">
<link rel="canonical" href="${esc(origin + opts.path)}">
<meta property="og:title" content="${esc(opts.title)}">
<meta property="og:description" content="${esc(opts.description)}">
<meta property="og:type" content="website">
<meta name="theme-color" content="#6C4CF1">
<link rel="icon" href="/favicon.ico">
<style>
:root{--bg:#F6F4FF;--card:#fff;--text:#15122B;--dim:#5D5878;--faint:#9A95B5;--border:#E6E1FA;--primary:#6C4CF1;--accent:#FF4D8D;--lime:#C6F432}
@media (prefers-color-scheme:dark){:root{--bg:#0B0918;--card:#17132C;--text:#F4F2FF;--dim:#B7B1D6;--faint:#726C93;--border:#2A2448;--primary:#8B70FF}}
*{box-sizing:border-box}body{margin:0;font-family:system-ui,-apple-system,"Segoe UI",Roboto,"Noto Sans Bengali",sans-serif;background:var(--bg);color:var(--text);line-height:1.5}
a{color:var(--primary);text-decoration:none}a:hover{text-decoration:underline}
.hero{background:linear-gradient(135deg,#6C4CF1,#9B4DF3 55%,#FF4D8D);color:#fff;padding:20px 16px 56px;border-radius:0 0 28px 28px}
.wrap{max-width:760px;margin:0 auto;padding:0 16px}.brand{font-weight:900;color:#fff;font-size:18px}
h1{font-size:28px;line-height:1.2;margin:18px 0 6px;letter-spacing:-.5px}.sub{opacity:.9;margin:0}
.card{background:var(--card);border:1px solid var(--border);border-radius:20px;padding:16px;margin:-36px 0 16px;box-shadow:0 10px 30px rgba(75,47,214,.12)}
.card+.card,.card.plain{margin-top:16px}
table{width:100%;border-collapse:collapse;font-size:15px}th{font-size:12px;text-transform:uppercase;color:var(--faint);text-align:left;padding:8px 6px}
td{padding:12px 6px;border-top:1px solid var(--border);vertical-align:top}.t{font-weight:800;font-variant-numeric:tabular-nums;white-space:nowrap}
.pill{display:inline-block;font-size:11px;font-weight:700;padding:2px 8px;border-radius:99px;background:rgba(108,76,241,.12);color:var(--primary)}
.muted{color:var(--dim);font-size:13px}.btn{display:inline-block;background:var(--primary);color:#fff;font-weight:800;padding:12px 18px;border-radius:14px;margin:4px 8px 4px 0}
.btn.alt{background:var(--lime);color:#15122B}.chips a{display:inline-block;margin:4px 6px 4px 0;padding:6px 12px;border-radius:99px;border:1px solid var(--border);background:var(--card);font-size:14px}
h2{font-size:18px;margin:24px 0 8px}footer{color:var(--faint);font-size:12px;text-align:center;padding:32px 16px}
</style>
</head>
<body>
${opts.body}
<footer>${esc(SITE_NAME)} · West Bengal bus timetable · পশ্চিমবঙ্গের বাসের সময়সূচি<br>Timings are a guide and may change. · <a href="/">Open the app</a></footer>
</body>
</html>`;
  return new Response(html, {
    status: opts.status ?? 200,
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300, s-maxage=1800' },
  });
}

function hero(title: string, sub: string) {
  return `<div class="hero"><div class="wrap"><a class="brand" href="/">🚌 ${esc(SITE_NAME)}</a><h1>${title}</h1><p class="sub">${sub}</p></div></div>`;
}

function notFound(c: Context<AppEnv>) {
  return page(c, {
    title: `Not found – ${SITE_NAME}`,
    description: 'Page not found',
    path: new URL(c.req.url).pathname,
    status: 404,
    body: `${hero('Page not found', 'এই পেজটা পাওয়া যায়নি')}<div class="wrap"><div class="card"><a class="btn" href="/">Search buses / বাস খুঁজুন</a></div></div>`,
  });
}

/** Edge-cache whole HTML responses for a while. */
async function edge(c: Context<AppEnv>, build: () => Promise<Response>): Promise<Response> {
  const cache = typeof caches !== 'undefined' ? caches.default : null;
  const key = new Request(new URL(c.req.url).toString(), { method: 'GET' });
  if (cache) {
    const hit = await cache.match(key);
    if (hit) return hit;
  }
  const res = await build();
  if (cache && res.status === 200) c.executionCtx.waitUntil(cache.put(key, res.clone()));
  return res;
}

// ------------------------------------------------------------------ /bus/<from>-to-<to>
site.get('/bus/:pair', (c) =>
  edge(c, async () => {
    const db = c.env.DB;
    const idx = await index(db);
    const pair = c.req.param('pair').toLowerCase();
    let from: StopRow | undefined;
    let to: StopRow | undefined;
    // stop slugs may themselves contain "-to-", so try every split point
    for (let i = pair.indexOf('-to-'); i !== -1 && !(from && to); i = pair.indexOf('-to-', i + 1)) {
      from = idx.bySlug.get(pair.slice(0, i));
      to = idx.bySlug.get(pair.slice(i + 4));
      if (!(from && to)) from = to = undefined;
    }
    if (!from || !to) return notFound(c);

    const { results } = await db
      .prepare(
        `SELECT t.id, t.bus_name, t.bus_type, t.days, t.fare, r.name AS route_name,
                COALESCE(a.dep_min, a.arr_min) AS dep, COALESCE(b.arr_min, b.dep_min) AS arr
         FROM trip_stops a JOIN trip_stops b ON b.trip_id = a.trip_id AND b.seq > a.seq
         JOIN trips t ON t.id = a.trip_id AND t.is_active = 1 JOIN routes r ON r.id = t.route_id AND r.is_active = 1
         WHERE a.stop_id = ?1 AND b.stop_id = ?2 ORDER BY COALESCE(a.dep_min, a.arr_min) IS NULL, COALESCE(a.dep_min, a.arr_min) % 1440`,
      )
      .bind(from.id, to.id)
      .all<{ id: string; bus_name: string | null; bus_type: string; days: string; fare: number | null; route_name: string; dep: number | null; arr: number | null }>();

    const fBn = from.name_bn ?? from.name;
    const tBn = to.name_bn ?? to.name;
    const n = results.length;
    const timed = results.filter((r) => r.dep != null);
    const first = timed.length ? fmt(timed[0].dep) : '';
    const last = timed.length ? fmt(timed[timed.length - 1].dep) : '';
    const rows = results
      .map(
        (r) => `<tr>
  <td class="t">${fmt(r.dep)}</td>
  <td class="t">${fmt(r.arr)}<div class="muted">${r.arr != null && r.dep != null ? dur(r.arr - r.dep) : ''}</div></td>
  <td><a href="/trip/${encodeURIComponent(r.id)}?from=${encodeURIComponent(from!.id)}&to=${encodeURIComponent(to!.id)}"><b>${esc(r.bus_name || r.route_name)}</b></a>
      <div class="muted"><span class="pill">${esc(TYPE[r.bus_type] ?? r.bus_type)}</span> ${esc(daysLabel(r.days))}${r.fare != null ? ` · ₹${esc(r.fare)}` : ''}</div></td>
</tr>`,
      )
      .join('');

    const desc = n
      ? `${n} buses from ${from.name} to ${to.name}.${first ? ` First bus ${first}, last bus ${last}.` : ''} ${fBn} থেকে ${tBn} বাসের সময়সূচি, স্টপেজ ও ভাড়া।`
      : `Bus timings from ${from.name} to ${to.name}. ${fBn} থেকে ${tBn} বাসের সময়।`;
    const reverse = `/bus/${idx.slugOf.get(to.id)}-to-${idx.slugOf.get(from.id)}`;

    return page(c, {
      title: `${from.name} to ${to.name} Bus Timing | ${fBn} থেকে ${tBn} বাসের সময় – ${SITE_NAME}`,
      description: desc,
      path: `/bus/${pair}`,
      body: `${hero(`${esc(from.name)} → ${esc(to.name)} bus timing`, `${esc(fBn)} থেকে ${esc(tBn)} বাসের সময়সূচি · ${n} buses`)}
<div class="wrap">
  <div class="card">
    ${n ? `<table><thead><tr><th>Departs</th><th>Arrives</th><th>Bus</th></tr></thead><tbody>${rows}</tbody></table>`
        : `<p>No buses found yet between these stops. এই দুই স্টপের মধ্যে এখনও কোনো বাস যোগ হয়নি।</p>`}
  </div>
  <a class="btn" href="/search?from=${encodeURIComponent(from.id)}&to=${encodeURIComponent(to.id)}">Live countdown in app ⚡</a>
  <a class="btn alt" href="${esc(reverse)}">${esc(to.name)} → ${esc(from.name)}</a>
  <h2>More / আরও</h2>
  <div class="chips"><a href="/bus-stop/${idx.slugOf.get(from.id)}">All buses at ${esc(from.name)}</a><a href="/bus-stop/${idx.slugOf.get(to.id)}">All buses at ${esc(to.name)}</a></div>
</div>`,
    });
  }),
);

// ------------------------------------------------------------------ /bus-stop/<stop>
site.get('/bus-stop/:slug', (c) =>
  edge(c, async () => {
    const db = c.env.DB;
    const idx = await index(db);
    const stop = idx.bySlug.get(c.req.param('slug').toLowerCase());
    if (!stop) return notFound(c);
    const { results } = await db
      .prepare(
        `SELECT t.id, t.bus_name, t.bus_type, t.days, r.name AS route_name, COALESCE(a.dep_min, a.arr_min) AS tm,
                (SELECT x.stop_id FROM trip_stops x WHERE x.trip_id = t.id ORDER BY x.seq DESC LIMIT 1) AS dest_id,
                (SELECT s.name FROM trip_stops x JOIN stops s ON s.id = x.stop_id WHERE x.trip_id = t.id ORDER BY x.seq DESC LIMIT 1) AS dest
         FROM trip_stops a JOIN trips t ON t.id = a.trip_id AND t.is_active = 1 JOIN routes r ON r.id = t.route_id AND r.is_active = 1
         WHERE a.stop_id = ?1 ORDER BY COALESCE(a.dep_min, a.arr_min) IS NULL, COALESCE(a.dep_min, a.arr_min) % 1440`,
      )
      .bind(stop.id)
      .all<{ id: string; bus_name: string | null; bus_type: string; days: string; route_name: string; tm: number | null; dest_id: string; dest: string }>();

    const rows = results
      .map(
        (r) => `<tr><td class="t">${fmt(r.tm)}</td>
<td><a href="/trip/${encodeURIComponent(r.id)}?from=${encodeURIComponent(stop.id)}"><b>${esc(r.bus_name || r.route_name)}</b></a>
<div class="muted"><span class="pill">${esc(TYPE[r.bus_type] ?? r.bus_type)}</span> ${esc(daysLabel(r.days))}</div></td>
<td>${r.dest_id === stop.id ? '<span class="muted">ends here</span>' : `→ <a href="/bus/${idx.slugOf.get(stop.id)}-to-${idx.slugOf.get(r.dest_id)}">${esc(r.dest)}</a>`}</td></tr>`,
      )
      .join('');
    const destinations = [...new Map(results.filter((r) => r.dest_id !== stop.id).map((r) => [r.dest_id, r.dest])).entries()];
    const bn = stop.name_bn ?? stop.name;
    return page(c, {
      title: `${stop.name} Bus Stand Timing – all buses | ${bn} বাসের সময় – ${SITE_NAME}`,
      description: `${results.length} buses pass ${stop.name}${stop.district ? `, ${stop.district}` : ''}. Departure times and destinations. ${bn} বাস স্ট্যান্ডের সব বাসের সময়।`,
      path: `/bus-stop/${c.req.param('slug').toLowerCase()}`,
      body: `${hero(`${esc(stop.name)} bus timing`, `${esc(bn)} · ${esc(stop.district ?? 'West Bengal')} · ${results.length} buses`)}
<div class="wrap">
  <div class="card">${results.length ? `<table><thead><tr><th>Time</th><th>Bus</th><th>Towards</th></tr></thead><tbody>${rows}</tbody></table>` : '<p>No buses yet.</p>'}</div>
  <a class="btn" href="/stop/${encodeURIComponent(stop.id)}">Live board in app ⚡</a>
  ${destinations.length ? `<h2>Buses from ${esc(stop.name)} to</h2><div class="chips">${destinations
    .map(([id, name]) => `<a href="/bus/${idx.slugOf.get(stop.id)}-to-${idx.slugOf.get(id)}">${esc(name)}</a>`)
    .join('')}</div>` : ''}
</div>`,
    });
  }),
);

// ------------------------------------------------------------------ /bus-route/<route>
site.get('/bus-route/:slug', (c) =>
  edge(c, async () => {
    const db = c.env.DB;
    const idx = await index(db);
    const route = idx.routes.find((r) => r.slug === c.req.param('slug').toLowerCase());
    if (!route) return notFound(c);
    const [rs, trips] = await db.batch([
      db.prepare(`SELECT s.id, s.name, s.name_bn, s.district, rs.offset_min FROM route_stops rs JOIN stops s ON s.id = rs.stop_id WHERE rs.route_id = ?1 ORDER BY rs.seq`).bind(route.id),
      db
        .prepare(
          `SELECT t.id, t.bus_name, t.bus_type, t.direction,
                  (SELECT COALESCE(dep_min, arr_min) FROM trip_stops WHERE trip_id = t.id ORDER BY seq LIMIT 1) AS first_min,
                  (SELECT COALESCE(arr_min, dep_min) FROM trip_stops WHERE trip_id = t.id ORDER BY seq DESC LIMIT 1) AS last_min
           FROM trips t WHERE t.route_id = ?1 AND t.is_active = 1 ORDER BY t.direction, first_min IS NULL, first_min % 1440`,
        )
        .bind(route.id),
    ]);
    const stops = rs.results as unknown as (StopRow & { offset_min: number })[];
    const tr = trips.results as { id: string; bus_name: string | null; bus_type: string; direction: string; first_min: number | null; last_min: number | null }[];
    const a = stops[0];
    const z = stops[stops.length - 1];
    const list = (dir: string) =>
      tr
        .filter((t) => t.direction === dir && t.first_min != null)
        .map((t) => `<tr><td class="t">${fmt(t.first_min)}</td><td class="t">${fmt(t.last_min)}</td><td><a href="/trip/${encodeURIComponent(t.id)}"><b>${esc(t.bus_name || route.name)}</b></a> <span class="pill">${esc(TYPE[t.bus_type] ?? t.bus_type)}</span></td></tr>`)
        .join('');
    const up = list('up');
    const down = list('down');
    return page(c, {
      title: `${route.name} Bus Route, Stoppage & Timing | ${route.name_bn ?? ''} – ${SITE_NAME}`,
      description: `${route.name} bus route: ${stops.length} stoppages${stops.length > 2 ? ` via ${stops.slice(1, -1).map((s) => s.name).join(', ')}` : ''}. ${tr.length} buses with timings.`,
      path: `/bus-route/${route.slug}`,
      body: `${hero(`${esc(route.name)} bus route`, `${esc(route.name_bn ?? '')} · ${stops.length} stoppages · ${tr.length} buses`)}
<div class="wrap">
  <div class="card"><h2 style="margin-top:0">Stoppages / স্টপেজ</h2><div class="chips">${stops
    .map((s) => `<a href="/bus-stop/${idx.slugOf.get(s.id)}">${esc(stopLabel(s))}</a>`)
    .join('')}</div></div>
  ${a && z && up ? `<div class="card plain"><h2 style="margin-top:0">${esc(a.name)} → ${esc(z.name)}</h2><table><thead><tr><th>Departs</th><th>Arrives</th><th>Bus</th></tr></thead><tbody>${up}</tbody></table></div>` : ''}
  ${a && z && down ? `<div class="card plain"><h2 style="margin-top:0">${esc(z.name)} → ${esc(a.name)}</h2><table><thead><tr><th>Departs</th><th>Arrives</th><th>Bus</th></tr></thead><tbody>${down}</tbody></table></div>` : ''}
  <a class="btn" href="/route/${encodeURIComponent(route.id)}">Open in app ⚡</a>
</div>`,
    });
  }),
);

// ------------------------------------------------------------------ sitemap / robots
site.get('/sitemap.xml', (c) =>
  edge(c, async () => {
    const db = c.env.DB;
    const idx = await index(db);
    const origin = new URL(c.req.url).origin;
    const { results } = await db
      .prepare(
        `SELECT DISTINCT a.stop_id AS f, b.stop_id AS t
         FROM trip_stops a JOIN trip_stops b ON b.trip_id = a.trip_id AND b.seq > a.seq
         JOIN trips tr ON tr.id = a.trip_id AND tr.is_active = 1 LIMIT 45000`,
      )
      .all<{ f: string; t: string }>();
    const urls = [
      `${origin}/`,
      ...idx.routes.map((r) => `${origin}/bus-route/${r.slug}`),
      ...idx.stops.map((s) => `${origin}/bus-stop/${idx.slugOf.get(s.id)}`),
      ...results.map((p) => `${origin}/bus/${idx.slugOf.get(p.f)}-to-${idx.slugOf.get(p.t)}`),
    ].slice(0, 50000);
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
      .map((u) => `<url><loc>${esc(u)}</loc></url>`)
      .join('\n')}\n</urlset>`;
    return new Response(xml, { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
  }),
);

site.get('/robots.txt', (c) => {
  const origin = new URL(c.req.url).origin;
  return c.text(`User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\n\nSitemap: ${origin}/sitemap.xml\n`);
});
