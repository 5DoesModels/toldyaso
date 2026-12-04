-- The Ref proposes a result after the deadline; it locks in after 24 hours unless someone objects
ALTER TABLE takes ADD COLUMN proposed TEXT;        -- hit | miss | objected
ALTER TABLE takes ADD COLUMN proposed_note TEXT;
ALTER TABLE takes ADD COLUMN proposed_at INTEGER;
ALTER TABLE takes ADD COLUMN deadline_auto INTEGER NOT NULL DEFAULT 0; -- 1 = settle date set by the Ref
