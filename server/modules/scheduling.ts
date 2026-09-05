import type { Express } from "express";
import type { DB } from "../db/database";
import { z } from "zod";
import { revision } from "../../shared/validation";
import {
  timeWindow,
  normalizedWindow,
  schedulable,
  checkBookingWindow,
} from "./availability";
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
  version,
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
        schedulable(c, w.site_id, w.assignee_id);
        const { start, end } = normalizedWindow(b, 12);
        checkBookingWindow(db, w.assignee_id, start, end);
        const bid = id();
        db.prepare(
          "INSERT INTO bookings(id,work_order_id,technician_id,starts_at,ends_at) VALUES (?,?,?,?,?)",
        ).run(bid, w.id, w.assignee_id, start, end);
        audit(c, w.site_id, "work_order", w.id, "scheduled", b);
        return { id: bid };
      })();
    }),
  );
  app.patch(
    "/api/bookings/:id",
    endpoint(db, (c, r) => {
      permit(c, ["admin", "manager"]);
      const input = timeWindow.extend({ version: revision }).parse(r.body);
      return db.transaction(() => {
        const b = one(db, "SELECT * FROM bookings WHERE id=?", r.params.id),
          w = one(db, "SELECT * FROM work_orders WHERE id=?", b.work_order_id);
        editable(c, w);
        version(b, input.version);
        schedulable(c, w.site_id, b.technician_id);
        const { start, end } = normalizedWindow(input, 12);
        checkBookingWindow(db, b.technician_id, start, end, b.id);
        db.prepare(
          "UPDATE bookings SET starts_at=?,ends_at=?,version=version+1 WHERE id=?",
        ).run(start, end, b.id);
        audit(c, w.site_id, "work_order", w.id, "rescheduled", {
          bookingId: b.id,
          previous: { start: b.starts_at, end: b.ends_at },
          next: { start, end },
        });
        return { ok: true };
      })();
    }),
  );
  app.delete(
    "/api/bookings/:id",
    endpoint(db, (c, r) => {
      permit(c, ["admin", "manager"]);
      return db.transaction(() => {
        const b = one(
          db,
          "SELECT b.*,w.site_id FROM bookings b JOIN work_orders w ON w.id=b.work_order_id WHERE b.id=?",
          r.params.id,
        );
        site(c, b.site_id);
        version(b, revision.parse(r.body?.version));
        db.prepare("DELETE FROM bookings WHERE id=?").run(b.id);
        audit(c, b.site_id, "work_order", b.work_order_id, "unscheduled");
        return { ok: true };
      })();
    }),
  );
}
