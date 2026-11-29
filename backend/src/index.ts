import { Hono } from 'hono';
import { cors } from 'hono/cors';

import { adminApi } from './admin';
import { HttpError } from './db';
import type { AppEnv } from './env';
import { publicApi } from './public';

const app = new Hono<AppEnv>();

app.use('/api/*', cors({ origin: '*', allowHeaders: ['Content-Type', 'Authorization'], allowMethods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'], maxAge: 86400 }));

app.get('/api/health', (c) => c.json({ ok: true }));
app.route('/api/admin', adminApi);
app.route('/api', publicApi);

app.notFound((c) => (c.req.path.startsWith('/api/') ? c.json({ error: 'Not found' }, 404) : c.env.ASSETS ? c.env.ASSETS.fetch(c.req.raw) : c.text('Not found', 404)));

app.onError((err, c) => {
  if (err instanceof HttpError) return c.json({ error: err.message }, err.status as 400);
  console.error(err);
  return c.json({ error: 'Internal error' }, 500);
});

export default app;
