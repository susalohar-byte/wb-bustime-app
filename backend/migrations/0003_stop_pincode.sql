-- Places in different areas can share a name (e.g. two "Joypur"s). A stop is now told apart by
-- name + district + PIN code, so the PIN code is stored and is part of the uniqueness rule.
ALTER TABLE stops ADD COLUMN pincode TEXT;
DROP INDEX IF EXISTS stops_name_district_uidx;
CREATE UNIQUE INDEX IF NOT EXISTS stops_name_district_pin_uidx
  ON stops (lower(name), lower(coalesce(district, '')), coalesce(pincode, ''));
