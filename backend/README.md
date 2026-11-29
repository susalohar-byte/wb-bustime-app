# WB BusTime — backend (Cloudflare Worker + D1)

One Worker serves:
- `/api/*`: JSON API for the mobile app (public, edge-cached) and the admin panel (`/api/admin/*`, Bearer token)
- `/admin/*`: the admin panel (static build of `../admin`)
- `/bus/<from>-to-<to>`, `/bus-stop/<stop>`, `/bus-route/<route>`, `/sitemap.xml`, `/robots.txt`: server-rendered SEO pages (`src/site.ts`; change `SITE_NAME` there when the brand name is final)
- everything else: the public website (Expo web build of `../app`, SPA fallback)

`npm run build:site` assembles `public/` (website + admin); `npm run deploy` runs it automatically.

Full Bengali setup guide: see the root `README.md`, step ১.

| Command | What it does |
|---|---|
| `npm run dev` | Local Worker + local D1 at http://localhost:8787 (needs `.dev.vars`) |
| `npm run build:site` | Builds website (`../app` for web) + admin into `public/` |
| `npm run deploy` | `build:site`, then deploys the Worker |
| `npm run db:migrate:local` / `:remote` | Applies `migrations/*.sql` |
| `npm run db:seed:local` / `:remote` | Loads sample data from `seed.sql` |
| `npm run seed:generate` | Regenerates `seed.sql` from `scripts/make-seed.mjs` |
| `npm run typecheck` | TypeScript check |

Secrets (`npx wrangler secret put NAME`): `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `JWT_SECRET` (≥ 32 random chars).

## Public API (used by the app)
`GET /api/config` · `GET /api/stops` · `GET /api/routes` · `GET /api/search?from=&to=` ·
`GET /api/stops/:id/departures` · `GET /api/trips/:id` · `GET /api/routes/:id` · `POST /api/feedback`

The app appends `?v=<data_version>`. Every admin write bumps `data_version`, so cached responses never go stale.

## Admin API
See `src/admin.ts`. All multi-row writes (route stop lists, trip timings, CSV import) run in a single D1 batch, so each one either fully succeeds or changes nothing.
