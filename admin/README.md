# WB BusTime — Admin panel

Web admin for the WB BusTime timetable database. Built with Vite + React + TypeScript and `react-router-dom`; it talks to the
Cloudflare Worker REST API in `../backend` (`/api/admin/*`, D1 database) through a small typed client (`src/lib/api.ts`).
No UI kit, one stylesheet (`src/styles.css`).

## Features

- **Login** with the single admin account (email/password set as Worker secrets). `POST /api/admin/login` returns a token (valid 7 days) that is kept in `localStorage` and sent as `Authorization: Bearer …`. Any `401` signs you out and shows the login screen.
- **Dashboard**: counts of stops, routes, trips and new feedback, the current `data_version`, and quick links.
- **Stops**: search, filter and paginate; create, edit and delete. Shows a clear message when a stop can't be deleted because routes or trips still use it.
- **Routes**: details, plus an ordered stop editor (searchable picker, create a stop inline, move up/down, offset minutes, km). Saving replaces the whole list atomically (`PUT /api/admin/routes/:id/stops`).
- **Trips** (per route): list sorted by first departure; create, edit, delete and enable/disable trips.
  - **Auto-generate times** from the route offsets with a start time and Up/Down direction (`POST /api/admin/trips/:id/generate`).
  - **Per-stop time editor**: HH:MM arrival and departure, add, remove or reorder stops, shift all times, save (atomic `PUT /api/admin/trips/:id/stops`).
  - **Duplicate with new start time** (server-side copy, `POST /api/admin/trips/:id/duplicate`).
- **CSV import**: parse in the browser, validate each row, preview, then import everything with one request (`POST /api/admin/import`). The server runs the whole import in **one transaction — all or nothing**. A sample template can be downloaded.
- **App settings** (`app_config`): AdMob (including a "Use Google test IDs" button), announcement, forced/soft update, maintenance mode, links and share text. There is also a "Force data refresh" button that bumps `data_version`.
- **Feedback**: filter by status and kind, see the linked trip and stop, mark seen/resolved/new, delete.

## Configuration

Nothing is required. The API base URL comes from `VITE_API_URL` and defaults to same-origin (`''`), so the build served by the
Worker simply calls `/api/...`. Set `VITE_API_URL` (see `.env.example`) only if you host the admin on a different origin than the API.

The admin credentials are Worker secrets, not admin settings: `ADMIN_EMAIL`, `ADMIN_PASSWORD` and `JWT_SECRET` (see `../backend`).

## Development

Run the Worker and the admin side by side:

```bash
# terminal 1 — API on http://localhost:8787 (local D1)
cd backend && npm install && npm run dev

# terminal 2 — admin on http://localhost:5174, /api is proxied to :8787 (vite.config.ts)
cd admin && npm install && npm run dev
```

Other scripts:

```bash
npm run typecheck  # tsc --noEmit (strict)
npm run build      # typecheck + production build into dist/
npm run preview    # serve the built dist/ locally (no /api proxy)
```

`wrangler dev` also serves the last `admin/dist` build at `/`, so after `npm run build` you can use the admin at http://localhost:8787/.

## Deploy

The admin is deployed **together with the Worker**: the Worker serves `admin/dist` as static assets (with SPA fallback, so deep
links like `/trips/…` work) next to the API on the same origin.

```bash
cd backend && npm run deploy   # builds admin/dist, then wrangler deploy
```

No separate static host, rewrites file or environment variables are needed.

## CSV import format

One row per stop of each trip, in travel order:

```
trip_key,route_name,bus_name,bus_type,operator,direction,days,stop_name,stop_name_bn,district,time
T1,Bankura – Medinipur,Maa Tara,ordinary,Private,up,0123456,Bankura,বাঁকুড়া,Bankura,05:30
T1,Bankura – Medinipur,Maa Tara,ordinary,Private,up,0123456,Taldangra,তালডাংরা,Bankura,06:15
```

- `trip_key` groups rows into one trip. `time` is 24-hour `HH:MM`. A time earlier than the previous stop rolls over to the next day (overnight buses).
- `days` takes the digits `0`–`6` (0 = Sunday); leave it blank for every day. `bus_type` is one of `ordinary, express, superfast, ac, govt, mini, night` (blank = ordinary). `direction` is `up` or `down` (blank = up).
- Stops are matched by (name, district) ignoring case and created when missing; a stop with a blank district reuses an existing stop of the same name if there is exactly one. Routes are matched by name and created when missing.
- If a route has no stops yet, its `route_stops` (with offsets) are built from the first `up` trip of that route in the file.
- The import is one transaction: if anything fails, nothing is written, so you can fix the file and import again.
- Each import creates new trips, so importing the same file twice creates duplicates.

## Notes

- Times are stored as integer minutes after midnight (`>= 1440` = next day). The editors show `HH:MM` with a `+1d` tag for next-day times.
- Saving route stops or trip timings replaces the old rows in a single transaction on the server. If it fails, nothing changes and your edits stay on screen so you can fix them and save again.
- Changing a route's stop list does not change timings of trips that already exist (`trip_stops` is self-contained). Regenerate or edit those trips if needed.
- The AdMob **App ID** must also be set in the mobile app's `app.json` before building. The value stored here is for reference only.
