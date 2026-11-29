-- WB BusTime — Cloudflare D1 (SQLite) schema
-- Times are "minutes after midnight" (8:05 AM = 485). >= 1440 means next day.
-- Booleans are INTEGER 0/1. trips.days is a JSON array (0 = Sunday … 6 = Saturday).

CREATE TABLE IF NOT EXISTS stops (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL CHECK (length(trim(name)) > 0),
  name_bn     TEXT,
  district    TEXT,
  lat         REAL,
  lng         REAL,
  is_popular  INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS stops_name_district_uidx ON stops (lower(name), lower(coalesce(district, '')));

CREATE TABLE IF NOT EXISTS routes (
  id           TEXT PRIMARY KEY,
  code         TEXT,
  name         TEXT NOT NULL CHECK (length(trim(name)) > 0),
  name_bn      TEXT,
  description  TEXT,
  is_featured  INTEGER NOT NULL DEFAULT 0,
  is_active    INTEGER NOT NULL DEFAULT 1,
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS route_stops (
  id          TEXT PRIMARY KEY,
  route_id    TEXT NOT NULL REFERENCES routes(id) ON DELETE CASCADE,
  stop_id     TEXT NOT NULL REFERENCES stops(id) ON DELETE RESTRICT,
  seq         INTEGER NOT NULL,
  offset_min  INTEGER NOT NULL DEFAULT 0 CHECK (offset_min >= 0),
  distance_km REAL,
  UNIQUE (route_id, seq),
  UNIQUE (route_id, stop_id)
);
CREATE INDEX IF NOT EXISTS route_stops_stop_idx ON route_stops (stop_id);

CREATE TABLE IF NOT EXISTS trips (
  id            TEXT PRIMARY KEY,
  route_id      TEXT NOT NULL REFERENCES routes(id) ON DELETE CASCADE,
  bus_name      TEXT,
  bus_number    TEXT,
  operator      TEXT,
  bus_type      TEXT NOT NULL DEFAULT 'ordinary'
                CHECK (bus_type IN ('ordinary','express','superfast','ac','govt','mini','night')),
  direction     TEXT NOT NULL DEFAULT 'up' CHECK (direction IN ('up','down')),
  days          TEXT NOT NULL DEFAULT '[0,1,2,3,4,5,6]',
  fare          REAL,
  contact_phone TEXT,
  notes         TEXT,
  is_active     INTEGER NOT NULL DEFAULT 1,
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at    TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS trips_route_idx ON trips (route_id);

CREATE TABLE IF NOT EXISTS trip_stops (
  trip_id  TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  seq      INTEGER NOT NULL,
  stop_id  TEXT NOT NULL REFERENCES stops(id) ON DELETE RESTRICT,
  arr_min  INTEGER CHECK (arr_min IS NULL OR arr_min >= 0),
  dep_min  INTEGER CHECK (dep_min IS NULL OR dep_min >= 0),
  PRIMARY KEY (trip_id, seq),
  CHECK (arr_min IS NOT NULL OR dep_min IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS trip_stops_stop_idx ON trip_stops (stop_id);

CREATE TABLE IF NOT EXISTS app_config (
  id                       INTEGER PRIMARY KEY CHECK (id = 1),
  ads_enabled              INTEGER NOT NULL DEFAULT 0,
  admob_android_app_id     TEXT,
  admob_ios_app_id         TEXT,
  banner_android           TEXT,
  interstitial_android     TEXT,
  app_open_android         TEXT,
  rewarded_android         TEXT,
  banner_ios               TEXT,
  interstitial_ios         TEXT,
  app_open_ios             TEXT,
  rewarded_ios             TEXT,
  show_banner_home         INTEGER NOT NULL DEFAULT 1,
  show_banner_results      INTEGER NOT NULL DEFAULT 1,
  show_banner_trip         INTEGER NOT NULL DEFAULT 1,
  show_banner_stop         INTEGER NOT NULL DEFAULT 1,
  interstitial_every_n     INTEGER NOT NULL DEFAULT 3 CHECK (interstitial_every_n >= 1),
  interstitial_min_gap_sec INTEGER NOT NULL DEFAULT 60 CHECK (interstitial_min_gap_sec >= 0),
  app_open_enabled         INTEGER NOT NULL DEFAULT 0,
  announcement_active      INTEGER NOT NULL DEFAULT 0,
  announcement             TEXT,
  announcement_bn          TEXT,
  min_version_code         INTEGER NOT NULL DEFAULT 1,
  latest_version_code      INTEGER NOT NULL DEFAULT 1,
  update_url               TEXT,
  maintenance_mode         INTEGER NOT NULL DEFAULT 0,
  maintenance_message      TEXT,
  privacy_url              TEXT,
  terms_url                TEXT,
  contact_email            TEXT,
  share_text               TEXT,
  data_version             INTEGER NOT NULL DEFAULT 1,
  updated_at               TEXT NOT NULL DEFAULT (datetime('now'))
);
INSERT OR IGNORE INTO app_config (id) VALUES (1);

CREATE TABLE IF NOT EXISTS feedback (
  id          TEXT PRIMARY KEY,
  kind        TEXT NOT NULL DEFAULT 'timing' CHECK (kind IN ('timing','missing_bus','suggestion','other')),
  trip_id     TEXT REFERENCES trips(id) ON DELETE SET NULL,
  stop_id     TEXT REFERENCES stops(id) ON DELETE SET NULL,
  message     TEXT NOT NULL CHECK (length(message) BETWEEN 3 AND 2000),
  contact     TEXT CHECK (contact IS NULL OR length(contact) <= 200),
  status      TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','seen','resolved')),
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS feedback_status_idx ON feedback (status, created_at);
