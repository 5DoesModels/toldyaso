-- Told Ya So schema v1
CREATE TABLE IF NOT EXISTS groups (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  invite_code TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS members (
  id TEXT PRIMARY KEY,
  group_id TEXT NOT NULL REFERENCES groups(id),
  name TEXT NOT NULL,
  device_id TEXT,              -- set when the person claims this name
  is_admin INTEGER NOT NULL DEFAULT 0,
  is_bot INTEGER NOT NULL DEFAULT 0,
  joined_at INTEGER,
  created_at INTEGER NOT NULL,
  UNIQUE (group_id, name)
);
CREATE INDEX IF NOT EXISTS members_device ON members(device_id);
CREATE TABLE IF NOT EXISTS takes (
  id TEXT PRIMARY KEY,
  group_id TEXT NOT NULL REFERENCES groups(id),
  author_id TEXT NOT NULL REFERENCES members(id),   -- who said it
  logged_by TEXT NOT NULL REFERENCES members(id),   -- who typed it in
  said_where TEXT NOT NULL DEFAULT 'app',           -- app | in_person | text | screenshot
  text TEXT NOT NULL,
  evidence TEXT,                                    -- pasted quote / receipt
  confidence INTEGER,                               -- 60 70 80 90 99 or NULL
  deadline TEXT,                                    -- YYYY-MM-DD or NULL
  verify TEXT NOT NULL DEFAULT 'self',              -- self | pending | confirmed | disputed
  dispute_note TEXT,
  status TEXT NOT NULL DEFAULT 'open',              -- open | struck | hit | miss
  created_at INTEGER NOT NULL,
  settled_at INTEGER,
  settled_by TEXT
);
CREATE INDEX IF NOT EXISTS takes_group ON takes(group_id, created_at);
CREATE TABLE IF NOT EXISTS sides (
  take_id TEXT NOT NULL REFERENCES takes(id),
  member_id TEXT NOT NULL REFERENCES members(id),
  side TEXT NOT NULL,            -- ride | fade
  odds_at INTEGER NOT NULL,      -- group odds (0-100) the take hits, when this side was picked
  flips INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (take_id, member_id)
);
CREATE TABLE IF NOT EXISTS votes (
  take_id TEXT NOT NULL REFERENCES takes(id),
  member_id TEXT NOT NULL REFERENCES members(id),
  vote TEXT NOT NULL,            -- stands | strike
  created_at INTEGER NOT NULL,
  PRIMARY KEY (take_id, member_id)
);
