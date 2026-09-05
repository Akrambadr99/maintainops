import type { Express } from "express";
import type { DB } from "../db/database";
import { z } from "zod";
import { endpoint, rows, site, permit, id, audit, one } from "../core";
export function organizations(app: Express, db: DB) {
  app.get(
    "/api/sites",
    endpoint(db, (c) =>
      rows(
        db,
        `SELECT * FROM sites WHERE org_id=? AND (?='admin' OR id IN (SELECT site_id FROM user_sites WHERE user_id=?)) ORDER BY name`,
        c.user.org_id,
        c.user.role,
        c.user.id,
      ),
    ),
  );
  app.get(
    "/api/organization",
    endpoint(db, (c) =>
      one(db, "SELECT * FROM organizations WHERE id=?", c.user.org_id),
    ),
  );
  app.get(
    "/api/sites/:siteId/team",
    endpoint(db, (c, r) => {
      site(c, String(r.params.siteId));
      return rows(
        db,
        "SELECT u.id,u.name,u.email,u.role,(SELECT group_concat(t.name, ', ') FROM team_members tm JOIN teams t ON t.id=tm.team_id WHERE tm.user_id=u.id AND t.site_id=us.site_id) AS team FROM users u JOIN user_sites us ON us.user_id=u.id WHERE us.site_id=? AND u.org_id=? AND u.active=1 ORDER BY u.name",
        r.params.siteId,
        c.user.org_id,
      );
    }),
  );
  app.post(
    "/api/sites",
    endpoint(db, (c, r) => {
      permit(c, ["admin"]);
      const b = z
        .object({
          name: z.string().trim().min(2).max(100),
          timezone: z.string().refine((v) => {
            try {
              new Intl.DateTimeFormat("en", { timeZone: v });
              return true;
            } catch {
              return false;
            }
          }, "Invalid timezone"),
        })
        .parse(r.body);
      const sid = id();
      db.prepare("INSERT INTO sites VALUES (?,?,?,?)").run(
        sid,
        c.user.org_id,
        b.name,
        b.timezone,
      );
      audit(c, sid, "site", sid, "created");
      return { id: sid };
    }),
  );
  app.post(
    "/api/sites/:siteId/members",
    endpoint(db, (c, r) => {
      permit(c, ["admin"]);
      const sid = String(r.params.siteId);
      site(c, sid);
      const b = z.object({ userId: z.string() }).parse(r.body);
      one(
        db,
        "SELECT id FROM users WHERE id=? AND org_id=?",
        b.userId,
        c.user.org_id,
      );
      db.transaction(() => {
        const result = db
          .prepare("INSERT OR IGNORE INTO user_sites VALUES (?,?)")
          .run(b.userId, sid);
        if (result.changes) {
          db.prepare("UPDATE users SET version=version+1 WHERE id=?").run(
            b.userId,
          );
          audit(c, sid, "membership", b.userId, "granted");
        }
      })();
    }),
  );
}
