CREATE TABLE organizations(id TEXT PRIMARY KEY,name TEXT NOT NULL);
CREATE TABLE sites(id TEXT PRIMARY KEY,org_id TEXT NOT NULL REFERENCES organizations(id),name TEXT NOT NULL,timezone TEXT NOT NULL DEFAULT 'UTC');
CREATE TABLE teams(id TEXT PRIMARY KEY,site_id TEXT NOT NULL REFERENCES sites(id),name TEXT NOT NULL);
CREATE TABLE users(id TEXT PRIMARY KEY,org_id TEXT NOT NULL REFERENCES organizations(id),name TEXT NOT NULL,email TEXT NOT NULL UNIQUE,password_hash TEXT NOT NULL,role TEXT NOT NULL CHECK(role IN ('admin','manager','technician','viewer')),active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE user_sites(user_id TEXT NOT NULL REFERENCES users(id),site_id TEXT NOT NULL REFERENCES sites(id),PRIMARY KEY(user_id,site_id));
CREATE TABLE team_members(team_id TEXT NOT NULL REFERENCES teams(id),user_id TEXT NOT NULL REFERENCES users(id),PRIMARY KEY(team_id,user_id));
CREATE TABLE sessions(token_hash TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),expires_at INTEGER NOT NULL);
CREATE INDEX sessions_expiry ON sessions(expires_at);
