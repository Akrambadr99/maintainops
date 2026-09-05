ALTER TABLE bookings ADD COLUMN version INTEGER NOT NULL DEFAULT 1;
CREATE TABLE technician_unavailability(id TEXT PRIMARY KEY,technician_id TEXT NOT NULL REFERENCES users(id),starts_at TEXT NOT NULL,ends_at TEXT NOT NULL,reason TEXT NOT NULL,CHECK(ends_at>starts_at));
CREATE INDEX unavailable_overlap ON technician_unavailability(technician_id,starts_at,ends_at);
