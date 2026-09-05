import type { Express } from "express";
import type { DB } from "../db/database";
import { z } from "zod";
import { text, date, revision } from "../../shared/validation";
import {
  endpoint,
  site,
  permit,
  one,
  rows,
  id,
  audit,
  Problem,
  version,
} from "../core";
import { createOrder } from "./work-orders";
import { snapshotProcedure } from "./procedures";
export function plans(app: Express, db: DB) {
  app.get(
    "/api/sites/:siteId/plans",
    endpoint(db, (c, r) => {
      site(c, String(r.params.siteId));
      return rows(
        db,
        "SELECT p.*,a.name AS asset,pr.title AS procedure_title,pr.version AS procedure_version FROM maintenance_plans p JOIN assets a ON a.id=p.asset_id LEFT JOIN procedures pr ON pr.id=p.procedure_id WHERE p.site_id=? ORDER BY next_due,p.id",
        r.params.siteId,
      ).map((p) => ({
        ...p,
        occurrences: rows(
          db,
          "SELECT o.due_date,w.id,w.status FROM plan_occurrences o JOIN work_orders w ON w.id=o.work_order_id WHERE o.plan_id=? ORDER BY o.due_date DESC",
          p.id,
        ),
      }));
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
          procedureId: text.nullable().default(null),
        })
        .parse(r.body);
      one(
        db,
        "SELECT id FROM assets WHERE id=? AND site_id=? AND status!='retired'",
        b.assetId,
        sid,
      );
      return db.transaction(() => {
        if (b.procedureId)
          one(
            db,
            "SELECT id FROM procedures WHERE id=? AND site_id=?",
            b.procedureId,
            sid,
          );
        const pid = id();
        db.prepare(
          "INSERT INTO maintenance_plans(id,site_id,asset_id,title,interval_days,next_due,procedure_id) VALUES (?,?,?,?,?,?,?)",
        ).run(
          pid,
          sid,
          b.assetId,
          b.title,
          b.intervalDays,
          b.nextDue,
          b.procedureId,
        );
        audit(c, sid, "plan", pid, "created");
        return { id: pid };
      })();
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
            if (p.procedure_id)
              snapshotProcedure(c, wid, p.site_id, p.procedure_id);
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
        db.prepare(
          "UPDATE maintenance_plans SET next_due=?,version=version+1 WHERE id=?",
        ).run(due, p.id);
        audit(c, p.site_id, "plan", p.id, "generated", { generated });
        return { generated };
      })();
    }),
  );
  app.put(
    "/api/plans/:id/configuration",
    endpoint(db, (c, r) => {
      permit(c, ["admin", "manager"]);
      const b = z
        .object({
          title: text,
          intervalDays: z.number().int().min(1).max(3650),
          nextDue: date,
          procedureId: text.nullable(),
          version: revision,
        })
        .parse(r.body);
      return db.transaction(() => {
        const p = one(
          db,
          "SELECT * FROM maintenance_plans WHERE id=?",
          r.params.id,
        );
        site(c, p.site_id);
        version(p, b.version);
        if (b.procedureId)
          one(
            db,
            "SELECT id FROM procedures WHERE id=? AND site_id=?",
            b.procedureId,
            p.site_id,
          );
        const latest = one(
          db,
          "SELECT max(due_date) AS due FROM plan_occurrences WHERE plan_id=?",
          p.id,
        ).due;
        if (latest && b.nextDue <= latest)
          throw new Problem(
            409,
            "Next due date must follow all already generated occurrences",
          );
        db.prepare(
          "UPDATE maintenance_plans SET title=?,interval_days=?,next_due=?,procedure_id=?,version=version+1 WHERE id=?",
        ).run(b.title, b.intervalDays, b.nextDue, b.procedureId, p.id);
        audit(c, p.site_id, "plan", p.id, "configuration_changed");
        return { ok: true };
      })();
    }),
  );
  app.patch(
    "/api/plans/:id",
    endpoint(db, (c, r) => {
      permit(c, ["admin", "manager"]);
      const b = z
        .object({ active: z.boolean(), version: revision.optional() })
        .parse(r.body);
      return db.transaction(() => {
        const p = one(
          db,
          "SELECT * FROM maintenance_plans WHERE id=?",
          r.params.id,
        );
        site(c, p.site_id);
        if (b.version !== undefined) version(p, b.version);
        if (
          b.active &&
          one(db, "SELECT status FROM assets WHERE id=?", p.asset_id).status ===
            "retired"
        )
          throw new Problem(
            409,
            "Reactivate the asset before resuming preventive maintenance",
          );
        db.prepare(
          "UPDATE maintenance_plans SET active=?,version=version+1 WHERE id=?",
        ).run(Number(b.active), p.id);
        audit(c, p.site_id, "plan", p.id, b.active ? "resumed" : "paused");
        return { ok: true };
      })();
    }),
  );
}
