# WB BusTime — Admin panel

Web admin for the WB BusTime timetable database (Supabase). Built with Vite + React + TypeScript, `@supabase/supabase-js` v2 and `react-router-dom`. No UI kit, one stylesheet (`src/styles.css`).

## Features

- **Login** with Supabase email/password. Access is checked with the `is_admin()` RPC; non-admins get the SQL to grant access.
- **Dashboard**: counts of stops, routes, trips and new feedback, the current `data_version`, and quick links.
- **Stops**: search, filter and paginate; create, edit and delete. Shows a clear message when a stop can't be deleted because routes or trips still use it.
- **Routes**: details, plus an ordered stop editor (searchable picker, create a stop inline, move up/down, offset minutes, km). Saving deletes and re-inserts `route_stops`, numbered 1..n.
- **Trips** (per route): list sorted by first departure; create, edit, delete and enable/disable trips.
  - **Auto-generate times** uses the `generate_trip_stops` RPC with a start time and Up/Down direction.
  - **Per-stop time editor**: HH:MM arrival and departure, add, remove or reorder stops, shift all times, save.
  - **Duplicate with new start time**.
- **CSV import**: parse in the browser, validate each row, preview, then import with progress and a summary. A sample template can be downloaded.
- **App settings** (`app_config` row 1): AdMob (including a "Use Google test IDs" button), announcement, forced/soft update, maintenance mode, links and share text. There is also a "Force data refresh" button that bumps `data_version`.
- **Feedback**: filter by status and kind, see the linked trip and stop, mark seen/resolved/new, delete.

## Setup

1. Run `supabase/schema.sql` (and optionally `supabase/seed.sql`) in the Supabase SQL Editor.
2. Create your admin user (Dashboard → Authentication → Users → Add user), then grant admin rights:
   ```sql
   insert into public.admins (user_id, email)
   select id, email from auth.users where email = 'you@example.com';
   ```
3. Configure env:
   ```bash
   cd admin
   cp .env.example .env.local
   # edit VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY (Project Settings → API)
   ```
   If either variable is missing, the app shows a setup screen instead of crashing.

The anon key is meant to be public. Every write is protected by RLS policies that require `public.is_admin()`.

## Development

```bash
npm install
npm run dev        # http://localhost:5174
npm run typecheck  # tsc --noEmit (strict)
npm run build      # typecheck + production build into dist/
npm run preview    # serve the built dist/ locally
```

## Deploy

This is a static single-page app: build it to `dist/` and host it anywhere. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in the host's environment variables. They are baked in at build time, so redeploy after changing them.

**Vercel**: import the repo and set **Root Directory** = `admin`. Framework preset: Vite (build `npm run build`, output `dist`). `vercel.json` already rewrites every path to `/index.html`, so deep links like `/trips/…` work.

**Netlify**: base directory `admin`, build command `npm run build`, publish directory `admin/dist`. `public/_redirects` (`/* /index.html 200`) is copied into `dist/` and handles SPA routing.

Other static hosts need an equivalent "fallback to index.html" rewrite.

Also add your deployed URL under Supabase → Authentication → URL Configuration (Site URL / Redirect URLs).

## CSV import format

One row per stop of each trip, in travel order:

```
trip_key,route_name,bus_name,bus_type,operator,direction,days,stop_name,stop_name_bn,district,time
T1,Bankura – Medinipur,Maa Tara,ordinary,Private,up,0123456,Bankura,বাঁকুড়া,Bankura,05:30
T1,Bankura – Medinipur,Maa Tara,ordinary,Private,up,0123456,Taldangra,তালডাংরা,Bankura,06:15
```

- `trip_key` groups rows into one trip. `time` is 24-hour `HH:MM`. A time earlier than the previous stop rolls over to the next day (overnight buses).
- `days` takes the digits `0`–`6` (0 = Sunday); leave it blank for every day. `bus_type` is one of `ordinary, express, superfast, ac, govt, mini, night` (blank = ordinary). `direction` is `up` or `down` (blank = up).
- Stops are matched by (name, district) ignoring case and created when missing. Routes are matched by name and created when missing.
- If a route has no stops yet, its `route_stops` (with offsets) are built from the first `up` trip of that route in the file.
- Each import creates new trips, so importing the same file twice creates duplicates.

## Notes

- Times are stored as integer minutes after midnight (`>= 1440` = next day). The editors show `HH:MM` with a `+1d` tag for next-day times.
- Saving route stops or trip timings deletes the old rows and inserts the new ones. These are two requests, not a transaction. If the insert fails, your edits stay on screen so you can fix them and save again.
- Changing a route's stop list does not change timings of trips that already exist (`trip_stops` is self-contained). Regenerate or edit those trips if needed.
- The AdMob **App ID** must also be set in the mobile app's `app.json` before building. The value stored here is for reference only.
