import type { Express } from "express";
import type { DB } from "../db/database";
import { z } from "zod";
import { text, date } from "../../shared/validation";
import { endpoint, site, permit, one, rows, id, audit, Problem } from "../core";
import { createOrder } from "./work-orders";
export function plans(app: Express, db: DB) {
  app.get(
    "/api/sites/:siteId/plans",
    endpoint(db, (c, r) => {
      site(c, String(r.params.siteId));
      return rows(
        db,
        "SELECT p.*,a.name AS asset FROM maintenance_plans p JOIN assets a ON a.id=p.asset_id WHERE p.site_id=? ORDER BY next_due,p.id",
        r.params.siteId,
      );
    }),
  );
  app.post(
    "/api/sites/:siteId/plans",
    endpoint(db, (c, r) => {
      permit(c, ["admin", "manager"]);
      const sid = String(r.params.siteId);
      site(c, sid);
      const b = z
        .object({
          assetId: text,
          title: text,
          intervalDays: z.number().int().min(1).max(3650),
          nextDue: date,
        })
        .parse(r.body);
      one(
        db,
        "SELECT id FROM assets WHERE id=? AND site_id=? AND status!='retired'",
        b.assetId,
        sid,
      );
      const pid = id();
      db.prepare("INSERT INTO maintenance_plans VALUES (?,?,?,?,?,?,1)").run(
        pid,
        sid,
        b.assetId,
        b.title,
        b.intervalDays,
        b.nextDue,
      );
      audit(c, sid, "plan", pid, "created");
      return { id: pid };
    }),
  );
  app.post(
    "/api/plans/:id/generate",
    endpoint(db, (c, r) => {
      permit(c, ["admin", "manager"]);
      const b = z.object({ through: date }).parse(r.body);
      return db.transaction(() => {
        const p = one(
          db,
          "SELECT * FROM maintenance_plans WHERE id=?",
          r.params.id,
        );
        site(c, p.site_id);
        if (!p.active) throw new Problem(409, "Plan is paused");
        let due = p.next_due;
        let generated = 0;
        while (due <= b.through) {
          if (generated >= 100)
            throw new Problem(400, "Generate at most 100 occurrences at once");
          if (
            !db
              .prepare(
                "SELECT 1 FROM plan_occurrences WHERE plan_id=? AND due_date=?",
              )
              .get(p.id, due)
          ) {
            const wid = createOrder(c, p.site_id, {
              assetId: p.asset_id,
              title: p.title,
              description: "Scheduled preventive maintenance",
              priority: "normal",
              dueDate: due,
              estimatedHours: 1,
            });
            db.prepare("INSERT INTO plan_occurrences VALUES (?,?,?)").run(
              p.id,
              due,
              wid,
            );
            generated++;
          }
          const d = new Date(due + "T00:00:00Z");
          d.setUTCDate(d.getUTCDate() + p.interval_days);
          due = d.toISOString().slice(0, 10);
        }
        db.prepare("UPDATE maintenance_plans SET next_due=? WHERE id=?").run(
          due,
          p.id,
        );
        audit(c, p.site_id, "plan", p.id, "generated", { generated });
        return { generated };
      })();
    }),
  );
  app.patch(
    "/api/plans/:id",
    endpoint(db, (c, r) => {
      permit(c, ["admin", "manager"]);
      const b = z.object({ active: z.boolean() }).parse(r.body);
      const p = one(
        db,
        "SELECT * FROM maintenance_plans WHERE id=?",
        r.params.id,
      );
      site(c, p.site_id);
      if (
        b.active &&
        one(db, "SELECT status FROM assets WHERE id=?", p.asset_id).status ===
          "retired"
      )
        throw new Problem(
          409,
          "Reactivate the asset before resuming preventive maintenance",
        );
      db.prepare("UPDATE maintenance_plans SET active=? WHERE id=?").run(
        Number(b.active),
        p.id,
      );
      audit(c, p.site_id, "plan", p.id, b.active ? "resumed" : "paused");
    }),
  );
}
