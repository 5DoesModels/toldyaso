-- Real-world lines (markets + news), their history, and member avatars
ALTER TABLE takes ADD COLUMN line INTEGER;          -- 1-99, chance it hits in the real world
ALTER TABLE takes ADD COLUMN line_source TEXT;      -- market | ref
ALTER TABLE takes ADD COLUMN line_note TEXT;
ALTER TABLE takes ADD COLUMN line_links TEXT;       -- JSON [{t,u}]
ALTER TABLE takes ADD COLUMN line_at INTEGER;
CREATE TABLE IF NOT EXISTS line_history (
  take_id TEXT NOT NULL REFERENCES takes(id),
  at INTEGER NOT NULL,
  line INTEGER NOT NULL,
  source TEXT NOT NULL,
  note TEXT
);
CREATE INDEX IF NOT EXISTS line_history_take ON line_history(take_id, at);
ALTER TABLE members ADD COLUMN color TEXT;
ALTER TABLE members ADD COLUMN icon TEXT;
