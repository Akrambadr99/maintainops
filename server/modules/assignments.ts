import type { Express } from "express";
import type { DB } from "../db/database";
import { z } from "zod";
import { revision } from "../../shared/validation";
import {
  endpoint,
  one,
  editable,
  version,
  audit,
  id,
  permit,
  Problem,
} from "../core";
export function assignments(app: Express, db: DB) {
  app.post(
    "/api/work-orders/:id/assignment",
    endpoint(db, (c, r) => {
      permit(c, ["admin", "manager"]);
      const b = z
        .object({ assigneeId: z.string().nullable(), version: revision })
        .parse(r.body);
      return db.transaction(() => {
        const w = one(db, "SELECT * FROM work_orders WHERE id=?", r.params.id);
        editable(c, w);
        version(w, b.version);
        if (b.assigneeId)
          one(
            db,
            "SELECT u.id FROM users u JOIN user_sites s ON s.user_id=u.id WHERE u.id=? AND s.site_id=? AND u.org_id=? AND u.active=1 AND u.role IN ('technician','manager','admin')",
            b.assigneeId,
            w.site_id,
            c.user.org_id,
          );
        if (
          db.prepare("SELECT 1 FROM bookings WHERE work_order_id=?").get(w.id)
        )
          throw new Problem(
            409,
            "Remove the existing booking before changing the assignee",
          );
        db.prepare(
          "UPDATE work_orders SET assignee_id=?,version=version+1 WHERE id=?",
        ).run(b.assigneeId, w.id);
        if (b.assigneeId)
          db.prepare(
            "INSERT INTO notifications(id,user_id,message,work_order_id) VALUES (?,?,?,?)",
          ).run(id(), b.assigneeId, `Assigned: ${w.title}`, w.id);
        audit(c, w.site_id, "work_order", w.id, "assigned", {
          assignee: b.assigneeId,
        });
        return { ok: true };
      })();
    }),
  );
}
