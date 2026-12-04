-- Debates: pasted arguments, the Ref's call, and the group's pick
CREATE TABLE IF NOT EXISTS debates (
  id TEXT PRIMARY KEY,
  group_id TEXT NOT NULL REFERENCES groups(id),
  title TEXT NOT NULL,
  side_a TEXT NOT NULL,
  side_b TEXT NOT NULL,
  transcript TEXT NOT NULL,
  created_by TEXT NOT NULL REFERENCES members(id),
  created_at INTEGER NOT NULL,
  ref_pick TEXT,          -- a | b | split
  ref_call TEXT,
  ref_reason TEXT,
  ref_at INTEGER
);
CREATE INDEX IF NOT EXISTS debates_group ON debates(group_id, created_at);
CREATE TABLE IF NOT EXISTS debate_votes (
  debate_id TEXT NOT NULL REFERENCES debates(id),
  member_id TEXT NOT NULL REFERENCES members(id),
  pick TEXT NOT NULL,     -- a | b
  created_at INTEGER NOT NULL,
  PRIMARY KEY (debate_id, member_id)
);
