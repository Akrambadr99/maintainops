ALTER TABLE inspections ADD COLUMN procedure_snapshot TEXT;
ALTER TABLE inspections ADD COLUMN request_key TEXT;
ALTER TABLE inspections ADD COLUMN submission TEXT;
CREATE UNIQUE INDEX inspection_submission ON inspections(asset_id,actor_id,request_key) WHERE request_key IS NOT NULL;
