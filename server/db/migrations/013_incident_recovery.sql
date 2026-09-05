ALTER TABLE incidents ADD COLUMN version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE incidents ADD COLUMN investigation TEXT NOT NULL DEFAULT '';
ALTER TABLE incidents ADD COLUMN resolved_at TEXT;
ALTER TABLE incidents ADD COLUMN resolved_by TEXT REFERENCES users(id);
CREATE TABLE incident_work_orders(incident_id TEXT NOT NULL REFERENCES incidents(id),work_order_id TEXT NOT NULL REFERENCES work_orders(id),PRIMARY KEY(incident_id,work_order_id));
INSERT INTO incident_work_orders SELECT id,work_order_id FROM incidents WHERE work_order_id IS NOT NULL;
