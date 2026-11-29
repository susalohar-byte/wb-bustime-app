-- Allow stops whose time is not known (many official timetables publish only the
-- departure time at the origin). Unknown = both arr_min and dep_min NULL.
-- SQLite cannot drop a CHECK constraint, so the table is rebuilt.
PRAGMA defer_foreign_keys = ON;

CREATE TABLE trip_stops_new (
  trip_id  TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  seq      INTEGER NOT NULL,
  stop_id  TEXT NOT NULL REFERENCES stops(id) ON DELETE RESTRICT,
  arr_min  INTEGER CHECK (arr_min IS NULL OR arr_min >= 0),
  dep_min  INTEGER CHECK (dep_min IS NULL OR dep_min >= 0),
  PRIMARY KEY (trip_id, seq)
);
INSERT INTO trip_stops_new (trip_id, seq, stop_id, arr_min, dep_min)
  SELECT trip_id, seq, stop_id, arr_min, dep_min FROM trip_stops;
DROP TABLE trip_stops;
ALTER TABLE trip_stops_new RENAME TO trip_stops;
CREATE INDEX IF NOT EXISTS trip_stops_stop_idx ON trip_stops (stop_id);

-- Where a trip's data came from (shown to admins; e.g. "NBSTC PDF 2026")
ALTER TABLE trips ADD COLUMN source TEXT;
