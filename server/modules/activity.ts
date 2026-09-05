import type { Express } from "express";
import type { DB } from "../db/database";
import { z } from "zod";
import { endpoint, site, rows, one } from "../core";
export function activity(app: Express, db: DB) {
  app.get(
    "/api/notifications",
    endpoint(db, (c) =>
      rows(
        db,
        "SELECT * FROM notifications WHERE user_id=? ORDER BY created_at DESC,id DESC LIMIT 200",
        c.user.id,
      ),
    ),
  );
  app.patch(
    "/api/notifications/:id",
    endpoint(db, (c, r) => {
      const b = z.object({ read: z.boolean() }).parse(r.body);
      one(
        db,
        "SELECT id FROM notifications WHERE id=? AND user_id=?",
        r.params.id,
        c.user.id,
      );
      db.prepare("UPDATE notifications SET read_at=? WHERE id=?").run(
        b.read ? new Date().toISOString() : null,
        r.params.id,
      );
    }),
  );
  app.get(
    "/api/sites/:siteId/audit",
    endpoint(db, (c, r) => {
      site(c, String(r.params.siteId));
      return rows(
        db,
        "SELECT e.*,u.name AS actor FROM audit_events e JOIN users u ON u.id=e.actor_id WHERE e.site_id=? ORDER BY e.created_at DESC,e.id DESC LIMIT 200",
        r.params.siteId,
      );
    }),
  );
}
