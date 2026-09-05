import type { Express } from "express";
import type { DB } from "../db/database";
import { z } from "zod";
import { endpoint, site, rows, one, Problem, type Row } from "../core";
const query = z.object({
  page: z.literal("1").optional(),
  cursor: z.string().max(500).optional(),
  type: z.string().max(80).default(""),
  unread: z.enum(["0", "1"]).default("0"),
});
function cursor(value: string | undefined) {
  if (!value) return ["", ""];
  try {
    return z
      .tuple([z.string().min(1).max(40), z.string().min(1).max(100)])
      .parse(JSON.parse(value));
  } catch {
    throw new Problem(400, "Invalid activity cursor");
  }
}
function page(items: Row[], paged: boolean) {
  if (!paged) return items;
  const more = items.length > 50,
    visible = items.slice(0, 50),
    last = visible.at(-1);
  return {
    items: visible,
    nextCursor:
      more && last ? JSON.stringify([last.created_at, last.id]) : null,
  };
}
const notificationAccess =
  "(n.work_order_id IS NULL OR (s.org_id=? AND (?='admin' OR EXISTS (SELECT 1 FROM user_sites us WHERE us.site_id=w.site_id AND us.user_id=?))))";
export function activity(app: Express, db: DB) {
  app.get(
    "/api/notifications",
    endpoint(db, (c, r) => {
      const q = query.parse(r.query),
        [time, key] = cursor(q.cursor);
      return page(
        rows(
          db,
          `SELECT n.*,w.site_id,s.name AS site_name FROM notifications n LEFT JOIN work_orders w ON w.id=n.work_order_id LEFT JOIN sites s ON s.id=w.site_id WHERE n.user_id=? AND ${notificationAccess} AND (?='0' OR n.read_at IS NULL) AND (?='' OR n.created_at<? OR (n.created_at=? AND n.id<?)) ORDER BY n.created_at DESC,n.id DESC LIMIT ?`,
          c.user.id,
          c.user.org_id,
          c.user.role,
          c.user.id,
          q.unread,
          time,
          time,
          time,
          key,
          q.page ? 51 : 200,
        ),
        !!q.page,
      );
    }),
  );
  app.patch(
    "/api/notifications/:id",
    endpoint(db, (c, r) => {
      const b = z.object({ read: z.boolean() }).parse(r.body);
      one(
        db,
        `SELECT n.id FROM notifications n LEFT JOIN work_orders w ON w.id=n.work_order_id LEFT JOIN sites s ON s.id=w.site_id WHERE n.id=? AND n.user_id=? AND ${notificationAccess}`,
        r.params.id,
        c.user.id,
        c.user.org_id,
        c.user.role,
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
      const q = query.parse(r.query),
        [time, key] = cursor(q.cursor);
      const result = rows(
        db,
        "SELECT e.*,u.name AS actor FROM audit_events e JOIN users u ON u.id=e.actor_id WHERE e.site_id=? AND (?='' OR e.entity_type=?) AND (?='' OR e.created_at<? OR (e.created_at=? AND e.id<?)) ORDER BY e.created_at DESC,e.id DESC LIMIT ?",
        r.params.siteId,
        q.type,
        q.type,
        time,
        time,
        time,
        key,
        q.page ? 51 : 200,
      );
      if (c.user.role !== "admin")
        for (const event of result) {
          if (
            event.entity_type === "user" &&
            event.action === "access_updated"
          ) {
            const details = JSON.parse(event.details);
            for (const state of [details.previous, details.next])
              if (state?.siteIds) {
                state.memberAtThisSite = state.siteIds.includes(
                  String(r.params.siteId),
                );
                delete state.siteIds;
              }
            event.details = JSON.stringify(details);
          }
        }
      return page(result, !!q.page);
    }),
  );
}
