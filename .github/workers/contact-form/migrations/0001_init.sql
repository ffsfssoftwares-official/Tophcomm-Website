-- Tophcomm Systems first-party analytics. One row per event. No raw IP address, no raw user agent and no cookie id is stored.
-- "vid" is a one-way hash that changes every day, so a visitor cannot be followed from one day to the next.
-- Safe to run more than once.
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts INTEGER NOT NULL,
  vid TEXT NOT NULL,
  type TEXT NOT NULL,
  entry INTEGER NOT NULL DEFAULT 0,
  path TEXT NOT NULL DEFAULT '',
  ref_host TEXT NOT NULL DEFAULT '',
  channel TEXT NOT NULL DEFAULT '',
  utm_source TEXT NOT NULL DEFAULT '',
  utm_medium TEXT NOT NULL DEFAULT '',
  utm_campaign TEXT NOT NULL DEFAULT '',
  country TEXT NOT NULL DEFAULT '',
  region TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  org TEXT NOT NULL DEFAULT '',
  device TEXT NOT NULL DEFAULT '',
  browser TEXT NOT NULL DEFAULT '',
  os TEXT NOT NULL DEFAULT '',
  lang TEXT NOT NULL DEFAULT '',
  screen TEXT NOT NULL DEFAULT '',
  name TEXT NOT NULL DEFAULT '',
  label TEXT NOT NULL DEFAULT '',
  secs INTEGER NOT NULL DEFAULT 0,
  scroll INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_events_ts ON events (ts);
CREATE INDEX IF NOT EXISTS idx_events_type_ts ON events (type, ts);
CREATE INDEX IF NOT EXISTS idx_events_vid_ts ON events (vid, ts);
