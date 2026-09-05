import type { Express } from "express";
import type { DB } from "../db/database";
import { z } from "zod";
import { date, text } from "../../shared/validation";
import { endpoint, permit, site, one, rows, id, audit, Problem } from "../core";
import { createOrder } from "./work-orders";
export function incidents(app: Express, db: DB) {
  app.get(
    "/api/sites/:siteId/incidents",
    endpoint(db, (c, r) => {
      site(c, String(r.params.siteId));
      return rows(
        db,
        "SELECT i.*,a.name AS asset FROM incidents i JOIN assets a ON a.id=i.asset_id WHERE i.site_id=? ORDER BY i.created_at DESC,i.id",
        r.params.siteId,
      );
    }),
  );
  app.post(
    "/api/assets/:id/incidents",
    endpoint(db, (c, r) => {
      permit(c, ["admin", "manager", "technician"]);
      const b = z
        .object({
          title: text,
          severity: z.enum(["minor", "major", "critical"]),
          dueDate: date,
        })
        .parse(r.body);
      return db.transaction(() => {
        const a = one(db, "SELECT * FROM assets WHERE id=?", r.params.id);
        site(c, a.site_id);
        const iid = id();
        const wid = createOrder(c, a.site_id, {
          assetId: a.id,
          title: b.title,
          description: "Incident corrective work",
          priority: b.severity === "critical" ? "critical" : "high",
          dueDate: b.dueDate,
          estimatedHours: 1,
        });
        db.prepare(
          "INSERT INTO incidents(id,site_id,asset_id,reported_by,title,severity,work_order_id) VALUES (?,?,?,?,?,?,?)",
        ).run(iid, a.site_id, a.id, c.user.id, b.title, b.severity, wid);
        audit(c, a.site_id, "incident", iid, "reported");
        return { id: iid, workOrderId: wid };
      })();
    }),
  );
  app.post(
    "/api/incidents/:id/resolve",
    endpoint(db, (c, r) => {
      permit(c, ["admin", "manager"]);
      const b = z
        .object({ resolution: z.string().trim().min(5).max(5000) })
        .parse(r.body);
      return db.transaction(() => {
        const i = one(db, "SELECT * FROM incidents WHERE id=?", r.params.id);
        site(c, i.site_id);
        if (i.status === "resolved")
          throw new Problem(409, "Incident already resolved");
        if (
          i.work_order_id &&
          one(db, "SELECT status FROM work_orders WHERE id=?", i.work_order_id)
            .status !== "completed"
        )
          throw new Problem(
            409,
            "Complete corrective work before resolving this incident",
          );
        db.prepare(
          "UPDATE incidents SET status='resolved',resolution=? WHERE id=?",
        ).run(b.resolution, i.id);
        audit(c, i.site_id, "incident", i.id, "resolved");
        return { ok: true };
      })();
    }),
  );
}
