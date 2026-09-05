CREATE TABLE comments(id TEXT PRIMARY KEY,work_order_id TEXT NOT NULL REFERENCES work_orders(id),author_id TEXT NOT NULL REFERENCES users(id),body TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE notifications(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),message TEXT NOT NULL,work_order_id TEXT REFERENCES work_orders(id),read_at TEXT,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE audit_events(id TEXT PRIMARY KEY,site_id TEXT NOT NULL REFERENCES sites(id),actor_id TEXT NOT NULL REFERENCES users(id),entity_type TEXT NOT NULL,entity_id TEXT NOT NULL,action TEXT NOT NULL,details TEXT NOT NULL DEFAULT '{}',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE saved_views(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),name TEXT NOT NULL,module TEXT NOT NULL,filters TEXT NOT NULL,UNIQUE(user_id,module,name));
CREATE INDEX audit_site ON audit_events(site_id,created_at);
