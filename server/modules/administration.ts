import type { Express } from "express";
import type { DB } from "../db/database";
import { z } from "zod";
import { text, revision } from "../../shared/validation";
import {
  endpoint,
  permit,
  site,
  one,
  rows,
  id,
  audit,
  Problem,
  version,
} from "../core";
import { hashPassword } from "../auth";
export function administration(app: Express, db: DB) {
  app.get(
    "/api/users",
    endpoint(db, (c) => {
      permit(c, ["admin"]);
      return rows(
        db,
        "SELECT id,name,email,role,active,version FROM users WHERE org_id=? ORDER BY name,id",
        c.user.org_id,
      ).map((u) => ({
        ...u,
        siteIds: rows(
          db,
          "SELECT site_id FROM user_sites WHERE user_id=? ORDER BY site_id",
          u.id,
        ).map((s) => s.site_id),
      }));
    }),
  );
  app.post(
    "/api/users",
    endpoint(db, (c, r) => {
      permit(c, ["admin"]);
      const b = z
        .object({
          name: text,
          email: z.email(),
          password: z.string().min(12).max(128),
          role: z.enum(["admin", "manager", "technician", "viewer"]),
          siteIds: z.array(text).min(1).max(100),
        })
        .parse(r.body);
      return db.transaction(() => {
        for (const sid of b.siteIds) site(c, sid);
        const uid = id();
        db.prepare(
          "INSERT INTO users(id,org_id,name,email,password_hash,role) VALUES (?,?,?,?,?,?)",
        ).run(
          uid,
          c.user.org_id,
          b.name,
          b.email.toLowerCase(),
          hashPassword(b.password),
          b.role,
        );
        for (const sid of new Set(b.siteIds)) {
          db.prepare("INSERT INTO user_sites VALUES (?,?)").run(uid, sid);
          audit(c, sid, "user", uid, "created");
        }
        return { id: uid };
      })();
    }),
  );
  app.patch(
    "/api/users/:id",
    endpoint(db, (c, r) => {
      permit(c, ["admin"]);
      const b = z
        .object({
          role: z.enum(["admin", "manager", "technician", "viewer"]),
          active: z.boolean(),
          version: revision,
          siteIds: z.array(text).max(100).optional(),
        })
        .parse(r.body);
      return db.transaction(() => {
        const u = one(
          db,
          "SELECT * FROM users WHERE id=? AND org_id=?",
          r.params.id,
          c.user.org_id,
        );
        version(u, b.version);
        if (u.id === c.user.id)
          throw new Problem(
            409,
            "Ask another administrator to change your access",
          );
        const previous = rows(
          db,
          "SELECT site_id FROM user_sites WHERE user_id=?",
          u.id,
        ).map((s) => s.site_id as string);
        const next = [...new Set(b.siteIds ?? previous)];
        for (const sid of next) site(c, sid);
        if (b.active && b.role !== "admin" && !next.length)
          throw new Problem(400, "Active users require at least one site");
        const assigned = rows(
          db,
          "SELECT site_id FROM work_orders WHERE assignee_id=? AND status NOT IN ('completed','cancelled')",
          u.id,
        );
        if (
          assigned.some(
            (w) =>
              !b.active || b.role === "viewer" || !next.includes(w.site_id),
          )
        )
          throw new Problem(
            409,
            "Reassign open work before removing technician access",
          );
        db.prepare(
          "UPDATE users SET role=?,active=?,version=version+1 WHERE id=?",
        ).run(b.role, Number(b.active), u.id);
        db.prepare("DELETE FROM user_sites WHERE user_id=?").run(u.id);
        for (const sid of next)
          db.prepare("INSERT INTO user_sites VALUES (?,?)").run(u.id, sid);
        db.prepare(
          "UPDATE teams SET version=version+1 WHERE id IN (SELECT team_id FROM team_members WHERE user_id=?) AND site_id NOT IN (SELECT site_id FROM user_sites WHERE user_id=?)",
        ).run(u.id, u.id);
        db.prepare(
          "DELETE FROM team_members WHERE user_id=? AND team_id IN (SELECT id FROM teams WHERE site_id NOT IN (SELECT site_id FROM user_sites WHERE user_id=?))",
        ).run(u.id, u.id);
        db.prepare("DELETE FROM sessions WHERE user_id=?").run(u.id);
        for (const sid of new Set([...previous, ...next]))
          audit(c, sid, "user", u.id, "access_updated", {
            previous: { role: u.role, active: !!u.active, siteIds: previous },
            next: { role: b.role, active: b.active, siteIds: next },
          });
        return { ok: true };
      })();
    }),
  );
  app.post(
    "/api/sites/:siteId/locations",
    endpoint(db, (c, r) => {
      permit(c, ["admin", "manager"]);
      const sid = String(r.params.siteId);
      site(c, sid);
      const b = z.object({ name: text }).parse(r.body);
      const lid = id();
      db.transaction(() => {
        db.prepare("INSERT INTO locations VALUES (?,?,?)").run(
          lid,
          sid,
          b.name,
        );
        audit(c, sid, "location", lid, "created");
      })();
      return { id: lid };
    }),
  );
  app.get(
    "/api/sites/:siteId/teams",
    endpoint(db, (c, r) => {
      site(c, String(r.params.siteId));
      return rows(
        db,
        "SELECT * FROM teams WHERE site_id=? ORDER BY name,id",
        r.params.siteId,
      ).map((t) => ({
        ...t,
        members: rows(
          db,
          "SELECT u.id,u.name FROM team_members m JOIN users u ON u.id=m.user_id WHERE m.team_id=? ORDER BY u.name,u.id",
          t.id,
        ),
      }));
    }),
  );
  app.post(
    "/api/sites/:siteId/teams",
    endpoint(db, (c, r) => {
      permit(c, ["admin", "manager"]);
      const sid = String(r.params.siteId);
      site(c, sid);
      const b = z.object({ name: text }).parse(r.body);
      const tid = id();
      db.transaction(() => {
        db.prepare("INSERT INTO teams(id,site_id,name) VALUES (?,?,?)").run(
          tid,
          sid,
          b.name,
        );
        audit(c, sid, "team", tid, "created");
      })();
      return { id: tid };
    }),
  );
  app.post(
    "/api/teams/:id/members",
    endpoint(db, (c, r) => {
      permit(c, ["admin", "manager"]);
      const b = z.object({ userId: text }).parse(r.body);
      const t = one(db, "SELECT * FROM teams WHERE id=?", r.params.id);
      site(c, t.site_id);
      one(
        db,
        "SELECT u.id FROM users u JOIN user_sites s ON s.user_id=u.id WHERE u.id=? AND u.org_id=? AND s.site_id=? AND u.active=1",
        b.userId,
        c.user.org_id,
        t.site_id,
      );
      db.transaction(() => {
        const result = db
          .prepare("INSERT OR IGNORE INTO team_members VALUES (?,?)")
          .run(t.id, b.userId);
        if (result.changes) {
          db.prepare("UPDATE teams SET version=version+1 WHERE id=?").run(t.id);
          audit(c, t.site_id, "team", t.id, "member_added", {
            userId: b.userId,
          });
        }
      })();
    }),
  );
}
