ALTER TABLE shipsite_events ADD COLUMN sid TEXT NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS shipsite_events_occurred_at
  ON shipsite_events (occurred_at);
