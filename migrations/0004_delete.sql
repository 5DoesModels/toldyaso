-- Deleted takes stay visible as a tombstone (who deleted it and when) unless an admin removes them for good
ALTER TABLE takes ADD COLUMN deleted_by TEXT;
ALTER TABLE takes ADD COLUMN deleted_at INTEGER;
