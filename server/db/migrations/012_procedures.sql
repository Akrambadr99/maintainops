CREATE TABLE procedures(id TEXT PRIMARY KEY,site_id TEXT NOT NULL REFERENCES sites(id),title TEXT NOT NULL,steps TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1);
ALTER TABLE maintenance_plans ADD COLUMN procedure_id TEXT REFERENCES procedures(id);
ALTER TABLE maintenance_plans ADD COLUMN version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE checklist_items ADD COLUMN position INTEGER NOT NULL DEFAULT 0;
CREATE TABLE work_procedures(work_order_id TEXT PRIMARY KEY REFERENCES work_orders(id),procedure_id TEXT NOT NULL REFERENCES procedures(id),title TEXT NOT NULL,version INTEGER NOT NULL,steps TEXT NOT NULL);
