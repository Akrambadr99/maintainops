import type { Express } from "express";
import type { DB } from "../db/database";
import { z } from "zod";
import {
  endpoint,
  permit,
  site,
  one,
  rows,
  editable,
  id,
  audit,
  Problem,
} from "../core";
export function scheduling(app: Express, db: DB) {
  app.get(
    "/api/sites/:siteId/schedule",
    endpoint(db, (c, r) => {
      site(c, String(r.params.siteId));
      return rows(
        db,
        "SELECT b.*,u.name AS technician,w.title,w.status FROM bookings b JOIN work_orders w ON w.id=b.work_order_id JOIN users u ON u.id=b.technician_id WHERE w.site_id=? ORDER BY b.starts_at,b.id",
        r.params.siteId,
      );
    }),
  );
  app.post(
    "/api/work-orders/:id/bookings",
    endpoint(db, (c, r) => {
      permit(c, ["admin", "manager"]);
      const b = z
        .object({ startsAt: z.iso.datetime(), endsAt: z.iso.datetime() })
        .parse(r.body);
      return db.transaction(() => {
        const w = one(db, "SELECT * FROM work_orders WHERE id=?", r.params.id);
        editable(c, w);
        if (!w.assignee_id)
          throw new Problem(409, "Assign a technician before scheduling");
        const start = new Date(b.startsAt).toISOString(),
          end = new Date(b.endsAt).toISOString();
        if (end <= start || Date.parse(end) - Date.parse(start) > 12 * 3600000)
          throw new Problem(
            400,
            "Bookings must be positive and at most 12 hours",
          );
        if (
          db
            .prepare(
              "SELECT 1 FROM bookings WHERE technician_id=? AND starts_at<? AND ends_at>?",
            )
            .get(w.assignee_id, end, start)
        )
          throw new Problem(
            409,
            "Technician already has an overlapping booking",
          );
        const bid = id();
        db.prepare("INSERT INTO bookings VALUES (?,?,?,?,?)").run(
          bid,
          w.id,
          w.assignee_id,
          start,
          end,
        );
        audit(c, w.site_id, "work_order", w.id, "scheduled", b);
        return { id: bid };
      })();
    }),
  );
  app.delete(
    "/api/bookings/:id",
    endpoint(db, (c, r) => {
      permit(c, ["admin", "manager"]);
      const b = one(
        db,
        "SELECT b.*,w.site_id FROM bookings b JOIN work_orders w ON w.id=b.work_order_id WHERE b.id=?",
        r.params.id,
      );
      site(c, b.site_id);
      db.prepare("DELETE FROM bookings WHERE id=?").run(b.id);
      audit(c, b.site_id, "work_order", b.work_order_id, "unscheduled");
    }),
  );
}
