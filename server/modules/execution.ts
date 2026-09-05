import type { Express } from "express";
import type { DB } from "../db/database";
import { z } from "zod";
import { orderInput, revision, text } from "../../shared/validation";
import {
  endpoint,
  permit,
  site,
  one,
  editable,
  version,
  id,
  audit,
  Problem,
} from "../core";
export function execution(app: Express, db: DB) {
  app.patch(
    "/api/work-orders/:id",
    endpoint(db, (c, r) => {
      permit(c, ["admin", "manager"]);
      const b = orderInput
        .omit({ assetId: true })
        .extend({ version: revision })
        .parse(r.body);
      return db.transaction(() => {
        const w = one(db, "SELECT * FROM work_orders WHERE id=?", r.params.id);
        editable(c, w);
        version(w, b.version);
        db.prepare(
          "UPDATE work_orders SET title=?,description=?,priority=?,due_date=?,estimated_hours=?,version=version+1 WHERE id=?",
        ).run(
          b.title,
          b.description,
          b.priority,
          b.dueDate,
          b.estimatedHours,
          w.id,
        );
        audit(c, w.site_id, "work_order", w.id, "planning_updated", {
          previous: {
            title: w.title,
            priority: w.priority,
            dueDate: w.due_date,
            estimatedHours: w.estimated_hours,
          },
          next: b,
        });
        return { ok: true };
      })();
    }),
  );
  app.post(
    "/api/work-orders/:id/labor",
    endpoint(db, (c, r) => {
      const b = z
        .object({
          minutes: z.number().int().min(1).max(1440),
          note: text,
          requestKey: z.uuid(),
        })
        .parse(r.body);
      return db.transaction(() => {
        const w = one(db, "SELECT * FROM work_orders WHERE id=?", r.params.id);
        site(c, w.site_id);
        permit(c, ["admin", "manager", "technician"]);
        const prior = db
          .prepare(
            "SELECT * FROM work_labor WHERE work_order_id=? AND actor_id=? AND request_key=?",
          )
          .get(w.id, c.user.id, b.requestKey) as
          Record<string, unknown> | undefined;
        if (prior) {
          if (prior.minutes !== b.minutes || prior.note !== b.note)
            throw new Problem(
              409,
              "This submission key was already used for different labor",
            );
          return { id: prior.id };
        }
        editable(c, w);
        const lid = id();
        db.prepare(
          "INSERT INTO work_labor(id,work_order_id,actor_id,minutes,note,request_key) VALUES (?,?,?,?,?,?)",
        ).run(lid, w.id, c.user.id, b.minutes, b.note, b.requestKey);
        audit(c, w.site_id, "work_order", w.id, "labor_recorded", {
          laborId: lid,
          minutes: b.minutes,
        });
        return { id: lid };
      })();
    }),
  );
  app.post(
    "/api/labor/:id/void",
    endpoint(db, (c, r) => {
      permit(c, ["admin", "manager"]);
      const b = z.object({ reason: text }).parse(r.body);
      return db.transaction(() => {
        const entry = one(
          db,
          "SELECT l.*,w.site_id FROM work_labor l JOIN work_orders w ON w.id=l.work_order_id WHERE l.id=?",
          r.params.id,
        );
        site(c, entry.site_id);
        if (entry.voided_at)
          throw new Problem(409, "Labor entry is already voided");
        db.prepare(
          "UPDATE work_labor SET voided_at=CURRENT_TIMESTAMP,void_reason=? WHERE id=?",
        ).run(b.reason, entry.id);
        audit(
          c,
          entry.site_id,
          "work_order",
          entry.work_order_id,
          "labor_voided",
          { laborId: entry.id, reason: b.reason },
        );
        return { ok: true };
      })();
    }),
  );
}
