ALTER TABLE incidents ADD COLUMN downtime_started_at TEXT;
ALTER TABLE incidents ADD COLUMN downtime_ended_at TEXT;
CREATE INDEX incidents_site_downtime ON incidents(site_id,downtime_ended_at);
