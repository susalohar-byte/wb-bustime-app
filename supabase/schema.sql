-- =====================================================================
-- WB BusTime — Supabase schema
-- Run this whole file once in Supabase Dashboard → SQL Editor.
-- Safe to re-run (uses IF NOT EXISTS / CREATE OR REPLACE).
-- Times are stored as "minutes after midnight" (int). 8:05 AM = 485.
-- Values >= 1440 mean the next day (overnight buses).
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- Admins ----------
create table if not exists public.admins (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  email      text,
  created_at timestamptz not null default now()
);

create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.admins where user_id = auth.uid()); $$;

-- ---------- Stops ----------
create table if not exists public.stops (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (length(trim(name)) > 0),
  name_bn     text,
  district    text,
  lat         double precision,
  lng         double precision,
  is_popular  boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create unique index if not exists stops_name_district_uidx
  on public.stops (lower(name), coalesce(lower(district), ''));

-- ---------- Routes ----------
create table if not exists public.routes (
  id           uuid primary key default gen_random_uuid(),
  code         text,
  name         text not null check (length(trim(name)) > 0),
  name_bn      text,
  description  text,
  is_featured  boolean not null default false,
  is_active    boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- Ordered stops of a route (forward / "up" direction).
-- offset_min = typical minutes from the first stop (used to auto-generate trip times).
create table if not exists public.route_stops (
  id          uuid primary key default gen_random_uuid(),
  route_id    uuid not null references public.routes(id) on delete cascade,
  stop_id     uuid not null references public.stops(id) on delete restrict,
  seq         int  not null,
  offset_min  int  not null default 0 check (offset_min >= 0),
  distance_km numeric(7,2),
  unique (route_id, seq),
  unique (route_id, stop_id)
);
create index if not exists route_stops_stop_idx on public.route_stops (stop_id);

-- ---------- Trips (one bus service on a route) ----------
create table if not exists public.trips (
  id            uuid primary key default gen_random_uuid(),
  route_id      uuid not null references public.routes(id) on delete cascade,
  bus_name      text,
  bus_number    text,
  operator      text,
  bus_type      text not null default 'ordinary'
                check (bus_type in ('ordinary','express','superfast','ac','govt','mini','night')),
  direction     text not null default 'up' check (direction in ('up','down')),
  days          smallint[] not null default '{0,1,2,3,4,5,6}', -- 0 = Sunday … 6 = Saturday
  fare          numeric(8,2),
  contact_phone text,
  notes         text,
  is_active     boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists trips_route_idx on public.trips (route_id);

-- Stop-by-stop times of a trip (self-contained, in travel order).
create table if not exists public.trip_stops (
  trip_id  uuid not null references public.trips(id) on delete cascade,
  seq      int  not null,
  stop_id  uuid not null references public.stops(id) on delete restrict,
  arr_min  int  check (arr_min is null or arr_min >= 0),
  dep_min  int  check (dep_min is null or dep_min >= 0),
  primary key (trip_id, seq),
  check (arr_min is not null or dep_min is not null)
);
create index if not exists trip_stops_stop_idx on public.trip_stops (stop_id);

-- ---------- App config (single row, controls the mobile app + AdMob) ----------
create table if not exists public.app_config (
  id                    int primary key default 1 check (id = 1),
  ads_enabled           boolean not null default false,
  admob_android_app_id  text,      -- informational; real App ID must be in app.json at build time
  admob_ios_app_id      text,
  banner_android        text,
  interstitial_android  text,
  app_open_android      text,
  rewarded_android      text,
  banner_ios            text,
  interstitial_ios      text,
  app_open_ios          text,
  rewarded_ios          text,
  show_banner_home      boolean not null default true,
  show_banner_results   boolean not null default true,
  show_banner_trip      boolean not null default true,
  show_banner_stop      boolean not null default true,
  interstitial_every_n  int not null default 3 check (interstitial_every_n >= 1),
  interstitial_min_gap_sec int not null default 60 check (interstitial_min_gap_sec >= 0),
  app_open_enabled      boolean not null default false,
  announcement_active   boolean not null default false,
  announcement          text,
  announcement_bn       text,
  min_version_code      int not null default 1,
  latest_version_code   int not null default 1,
  update_url            text,
  maintenance_mode      boolean not null default false,
  maintenance_message   text,
  privacy_url           text,
  terms_url             text,
  contact_email         text,
  share_text            text,
  data_version          int not null default 1,
  updated_at            timestamptz not null default now()
);
insert into public.app_config (id) values (1) on conflict (id) do nothing;

-- ---------- User feedback / wrong-timing reports ----------
create table if not exists public.feedback (
  id          uuid primary key default gen_random_uuid(),
  kind        text not null default 'timing' check (kind in ('timing','missing_bus','suggestion','other')),
  trip_id     uuid references public.trips(id) on delete set null,
  stop_id     uuid references public.stops(id) on delete set null,
  message     text not null check (length(message) between 3 and 2000),
  contact     text check (contact is null or length(contact) <= 200),
  status      text not null default 'new' check (status in ('new','seen','resolved')),
  created_at  timestamptz not null default now()
);

-- ---------- updated_at + data_version triggers ----------
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end; $$;

drop trigger if exists t_stops_touch on public.stops;
create trigger t_stops_touch before update on public.stops for each row execute function public.touch_updated_at();
drop trigger if exists t_routes_touch on public.routes;
create trigger t_routes_touch before update on public.routes for each row execute function public.touch_updated_at();
drop trigger if exists t_trips_touch on public.trips;
create trigger t_trips_touch before update on public.trips for each row execute function public.touch_updated_at();
drop trigger if exists t_cfg_touch on public.app_config;
create trigger t_cfg_touch before update on public.app_config for each row execute function public.touch_updated_at();

-- Any timetable change bumps data_version so apps refresh their cache.
create or replace function public.bump_data_version()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.app_config set data_version = data_version + 1 where id = 1;
  return null;
end; $$;

do $$
declare t text;
begin
  foreach t in array array['stops','routes','route_stops','trips','trip_stops'] loop
    execute format('drop trigger if exists t_%1$s_ver on public.%1$s', t);
    execute format('create trigger t_%1$s_ver after insert or update or delete on public.%1$s
                    for each statement execute function public.bump_data_version()', t);
  end loop;
end $$;

-- ---------- Row Level Security ----------
alter table public.admins      enable row level security;
alter table public.stops       enable row level security;
alter table public.routes      enable row level security;
alter table public.route_stops enable row level security;
alter table public.trips       enable row level security;
alter table public.trip_stops  enable row level security;
alter table public.app_config  enable row level security;
alter table public.feedback    enable row level security;

do $$
declare t text;
begin
  foreach t in array array['stops','routes','route_stops','trips','trip_stops','app_config'] loop
    execute format('drop policy if exists "%1$s public read" on public.%1$s', t);
    execute format('drop policy if exists "%1$s admin write" on public.%1$s', t);
    execute format('create policy "%1$s admin write" on public.%1$s for all to authenticated
                    using (public.is_admin()) with check (public.is_admin())', t);
  end loop;
end $$;

create policy "stops public read"       on public.stops       for select using (true);
create policy "routes public read"      on public.routes      for select using (is_active or public.is_admin());
create policy "route_stops public read" on public.route_stops for select using (true);
create policy "trips public read"       on public.trips       for select using (is_active or public.is_admin());
create policy "trip_stops public read"  on public.trip_stops  for select using (true);
create policy "app_config public read"  on public.app_config  for select using (true);

drop policy if exists "admins self read" on public.admins;
create policy "admins self read" on public.admins for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists "feedback anon insert" on public.feedback;
drop policy if exists "feedback admin all" on public.feedback;
create policy "feedback anon insert" on public.feedback for insert to anon, authenticated
  with check (status = 'new');
create policy "feedback admin all" on public.feedback for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ---------- RPC: search buses between two stops ----------
create or replace function public.search_trips(p_from uuid, p_to uuid)
returns table (
  trip_id uuid, route_id uuid, route_name text, route_name_bn text,
  bus_name text, bus_number text, operator text, bus_type text, days smallint[], fare numeric,
  from_seq int, to_seq int, dep_min int, arr_min int, stops_between int,
  origin_name text, destination_name text
)
language sql stable set search_path = public as $$
  select t.id, t.route_id, r.name, r.name_bn,
         t.bus_name, t.bus_number, t.operator, t.bus_type, t.days, t.fare,
         a.seq, b.seq,
         coalesce(a.dep_min, a.arr_min), coalesce(b.arr_min, b.dep_min),
         b.seq - a.seq - 1,
         (select s.name from trip_stops x join stops s on s.id = x.stop_id
            where x.trip_id = t.id order by x.seq asc limit 1),
         (select s.name from trip_stops x join stops s on s.id = x.stop_id
            where x.trip_id = t.id order by x.seq desc limit 1)
  from trip_stops a
  join trip_stops b on b.trip_id = a.trip_id and b.seq > a.seq
  join trips  t on t.id = a.trip_id and t.is_active
  join routes r on r.id = t.route_id and r.is_active
  where a.stop_id = p_from and b.stop_id = p_to
  order by coalesce(a.dep_min, a.arr_min) % 1440;
$$;

-- ---------- RPC: all buses passing a stop (departure board) ----------
create or replace function public.stop_departures(p_stop uuid)
returns table (
  trip_id uuid, route_id uuid, route_name text, bus_name text, bus_type text, days smallint[],
  seq int, time_min int, origin_name text, destination_name text, is_last boolean
)
language sql stable set search_path = public as $$
  select t.id, t.route_id, r.name, t.bus_name, t.bus_type, t.days,
         a.seq, coalesce(a.dep_min, a.arr_min),
         (select s.name from trip_stops x join stops s on s.id = x.stop_id
            where x.trip_id = t.id order by x.seq asc limit 1),
         (select s.name from trip_stops x join stops s on s.id = x.stop_id
            where x.trip_id = t.id order by x.seq desc limit 1),
         not exists (select 1 from trip_stops y where y.trip_id = t.id and y.seq > a.seq)
  from trip_stops a
  join trips  t on t.id = a.trip_id and t.is_active
  join routes r on r.id = t.route_id and r.is_active
  where a.stop_id = p_stop
  order by coalesce(a.dep_min, a.arr_min) % 1440;
$$;

-- ---------- RPC (admin): auto-fill a trip's stop times from route offsets ----------
-- p_reverse = true builds the "down" direction (last stop → first stop).
create or replace function public.generate_trip_stops(p_trip uuid, p_start_min int, p_reverse boolean default false)
returns int
language plpgsql set search_path = public as $$
declare
  v_route uuid; v_total int; v_count int;
begin
  if not public.is_admin() and current_user not in ('postgres','supabase_admin','service_role') then
    raise exception 'not authorized';
  end if;
  select route_id into v_route from trips where id = p_trip;
  if v_route is null then raise exception 'trip not found'; end if;
  select coalesce(max(offset_min), 0) into v_total from route_stops where route_id = v_route;

  delete from trip_stops where trip_id = p_trip;

  insert into trip_stops (trip_id, seq, stop_id, arr_min, dep_min)
  select p_trip,
         row_number() over (order by case when p_reverse then -rs.seq else rs.seq end)::int,
         rs.stop_id,
         p_start_min + case when p_reverse then v_total - rs.offset_min else rs.offset_min end,
         p_start_min + case when p_reverse then v_total - rs.offset_min else rs.offset_min end
  from route_stops rs where rs.route_id = v_route;

  get diagnostics v_count = row_count;
  update trips set direction = case when p_reverse then 'down' else 'up' end where id = p_trip;
  return v_count;
end; $$;

-- ---------- RPC (admin): atomically replace a route's stop list ----------
-- p_rows: [{"stop_id": "...", "offset_min": 0, "distance_km": 0}, ...] in order.
create or replace function public.replace_route_stops(p_route uuid, p_rows jsonb)
returns int
language plpgsql set search_path = public as $$
declare v_count int;
begin
  if not public.is_admin() then raise exception 'not authorized'; end if;
  delete from route_stops where route_id = p_route;
  insert into route_stops (route_id, stop_id, seq, offset_min, distance_km)
  select p_route, (r->>'stop_id')::uuid, ord::int,
         coalesce((r->>'offset_min')::int, 0), nullif(r->>'distance_km', '')::numeric
  from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) with ordinality as x(r, ord);
  get diagnostics v_count = row_count;
  return v_count;
end; $$;

-- ---------- RPC (admin): atomically replace a trip's stop timings ----------
-- p_rows: [{"stop_id": "...", "arr_min": 485, "dep_min": 487}, ...] in travel order.
create or replace function public.replace_trip_stops(p_trip uuid, p_rows jsonb)
returns int
language plpgsql set search_path = public as $$
declare v_count int;
begin
  if not public.is_admin() then raise exception 'not authorized'; end if;
  delete from trip_stops where trip_id = p_trip;
  insert into trip_stops (trip_id, seq, stop_id, arr_min, dep_min)
  select p_trip, ord::int, (r->>'stop_id')::uuid,
         nullif(r->>'arr_min', '')::int, nullif(r->>'dep_min', '')::int
  from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) with ordinality as x(r, ord);
  get diagnostics v_count = row_count;
  return v_count;
end; $$;

grant execute on function public.replace_route_stops(uuid, jsonb) to authenticated;
grant execute on function public.replace_trip_stops(uuid, jsonb)  to authenticated;

grant execute on function public.search_trips(uuid, uuid)       to anon, authenticated;
grant execute on function public.stop_departures(uuid)          to anon, authenticated;
grant execute on function public.generate_trip_stops(uuid, int, boolean) to authenticated;
grant execute on function public.is_admin()                     to anon, authenticated;

-- =====================================================================
-- AFTER creating your admin user (Authentication → Users → Add user),
-- run this once, replacing the email:
--
--   insert into public.admins (user_id, email)
--   select id, email from auth.users where email = 'you@example.com';
-- =====================================================================
