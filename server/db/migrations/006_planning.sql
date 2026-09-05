CREATE TABLE maintenance_plans(id TEXT PRIMARY KEY,site_id TEXT NOT NULL REFERENCES sites(id),asset_id TEXT NOT NULL REFERENCES assets(id),title TEXT NOT NULL,interval_days INTEGER NOT NULL CHECK(interval_days BETWEEN 1 AND 3650),next_due TEXT NOT NULL,active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE plan_occurrences(plan_id TEXT NOT NULL REFERENCES maintenance_plans(id),due_date TEXT NOT NULL,work_order_id TEXT NOT NULL REFERENCES work_orders(id),PRIMARY KEY(plan_id,due_date));
CREATE TABLE bookings(id TEXT PRIMARY KEY,work_order_id TEXT NOT NULL REFERENCES work_orders(id),technician_id TEXT NOT NULL REFERENCES users(id),starts_at TEXT NOT NULL,ends_at TEXT NOT NULL,CHECK(ends_at>starts_at));
CREATE INDEX bookings_overlap ON bookings(technician_id,starts_at,ends_at);
