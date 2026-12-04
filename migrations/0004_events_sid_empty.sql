-- Preview and production already have sid (added on first write, and
-- recorded in migrations/0003_events_sid.sql). A second ALTER fails with
-- "duplicate column name: sid", so this file stays applied as a no-op.
SELECT 1;
