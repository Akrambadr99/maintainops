ALTER TABLE assets ADD COLUMN parent_asset_id TEXT REFERENCES assets(id);
CREATE INDEX assets_parent ON assets(parent_asset_id);
