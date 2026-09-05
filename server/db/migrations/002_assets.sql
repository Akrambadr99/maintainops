CREATE TABLE locations(id TEXT PRIMARY KEY,site_id TEXT NOT NULL REFERENCES sites(id),name TEXT NOT NULL,UNIQUE(site_id,name));
CREATE TABLE assets(id TEXT PRIMARY KEY,site_id TEXT NOT NULL REFERENCES sites(id),location_id TEXT NOT NULL REFERENCES locations(id),tag TEXT NOT NULL,name TEXT NOT NULL,category TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'operational' CHECK(status IN ('operational','maintenance','retired')),serial TEXT NOT NULL DEFAULT '',warranty_until TEXT,version INTEGER NOT NULL DEFAULT 1,UNIQUE(site_id,tag));
CREATE TABLE asset_history(id TEXT PRIMARY KEY,asset_id TEXT NOT NULL REFERENCES assets(id),work_order_id TEXT,summary TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX assets_site ON assets(site_id,name);
