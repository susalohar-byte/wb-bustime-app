import { Hono } from 'hono';
import { cors } from 'hono/cors';

import { adminApi } from './admin';
import { HttpError } from './db';
import type { AppEnv } from './env';
import { publicApi } from './public';
import { site } from './site';

const app = new Hono<AppEnv>();

app.use('/api/*', cors({ origin: '*', allowHeaders: ['Content-Type', 'Authorization'], allowMethods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'], maxAge: 86400 }));

app.get('/api/health', (c) => c.json({ ok: true }));
app.route('/api/admin', adminApi);
app.route('/api', publicApi);

// Admin panel (static build in public/admin): deep links fall back to its index.html
app.get('/admin', (c) => c.redirect('/admin/', 301));
app.get('/admin/*', async (c) => {
  if (!c.env.ASSETS) return c.text('Not found', 404);
  // Files (js/css/svg…) are served as-is; every other /admin/... path is a client-side
  // route of the admin SPA, so serve its index.html (the global SPA fallback would
  // otherwise return the website's index.html).
  if (/\.[a-z0-9]+$/i.test(new URL(c.req.url).pathname)) return c.env.ASSETS.fetch(c.req.raw);
  return c.env.ASSETS.fetch(new Request(new URL('/admin/', c.req.url), c.req.raw));
});

// Search-engine pages + sitemap (everything else is the web app, served as static assets)
app.route('/', site);

app.notFound((c) => (c.req.path.startsWith('/api/') ? c.json({ error: 'Not found' }, 404) : c.env.ASSETS ? c.env.ASSETS.fetch(c.req.raw) : c.text('Not found', 404)));

app.onError((err, c) => {
  if (err instanceof HttpError) return c.json({ error: err.message }, err.status as 400);
  console.error(err);
  return c.json({ error: 'Internal error' }, 500);
});

export default app;
