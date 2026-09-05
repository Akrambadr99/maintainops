import type { Express } from "express";
import type { DB } from "../db/database";
import { z } from "zod";
import { text } from "../../shared/validation";
import { endpoint, permit, site, one, rows, id, audit, Problem } from "../core";
import { hashPassword } from "../auth";
export function administration(app: Express, db: DB) {
  app.get(
    "/api/users",
    endpoint(db, (c) => {
      permit(c, ["admin"]);
      return rows(
        db,
        "SELECT id,name,email,role,active FROM users WHERE org_id=? ORDER BY name",
        c.user.org_id,
      );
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
        })
        .parse(r.body);
      return db.transaction(() => {
        const u = one(
          db,
          "SELECT * FROM users WHERE id=? AND org_id=?",
          r.params.id,
          c.user.org_id,
        );
        if (u.id === c.user.id)
          throw new Problem(
            409,
            "Ask another administrator to change your access",
          );
        if (
          (!b.active || b.role === "viewer") &&
          db
            .prepare(
              "SELECT 1 FROM work_orders WHERE assignee_id=? AND status NOT IN ('completed','cancelled')",
            )
            .get(u.id)
        )
          throw new Problem(
            409,
            "Reassign open work before removing technician access",
          );
        db.prepare("UPDATE users SET role=?,active=? WHERE id=?").run(
          b.role,
          Number(b.active),
          u.id,
        );
        db.prepare("DELETE FROM sessions WHERE user_id=?").run(u.id);
        for (const s of rows(
          db,
          "SELECT site_id FROM user_sites WHERE user_id=?",
          u.id,
        ))
          audit(c, s.site_id, "user", u.id, "access_updated", {
            role: b.role,
            active: b.active,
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
        "SELECT * FROM teams WHERE site_id=? ORDER BY name",
        r.params.siteId,
      );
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
        db.prepare("INSERT INTO teams VALUES (?,?,?)").run(tid, sid, b.name);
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
        db.prepare("INSERT OR IGNORE INTO team_members VALUES (?,?)").run(
          t.id,
          b.userId,
        );
        audit(c, t.site_id, "team", t.id, "member_added", { userId: b.userId });
      })();
    }),
  );
}
