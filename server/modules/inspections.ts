import type { Express } from "express";
import type { DB } from "../db/database";
import { z } from "zod";
import { date } from "../../shared/validation";
import { endpoint, permit, site, one, rows, id, audit } from "../core";
import { createOrder } from "./work-orders";
export function inspections(app: Express, db: DB) {
  app.get(
    "/api/sites/:siteId/inspections",
    endpoint(db, (c, r) => {
      site(c, String(r.params.siteId));
      return rows(
        db,
        "SELECT i.*,a.name AS asset FROM inspections i JOIN assets a ON a.id=i.asset_id WHERE a.site_id=? ORDER BY i.created_at DESC,i.id",
        r.params.siteId,
      );
    }),
  );
  app.post(
    "/api/assets/:id/inspections",
    endpoint(db, (c, r) => {
      permit(c, ["admin", "manager", "technician"]);
      const b = z
        .object({
          result: z.enum(["pass", "fail"]),
          notes: z.string().trim().min(5).max(5000),
          dueDate: date,
        })
        .parse(r.body);
      return db.transaction(() => {
        const a = one(db, "SELECT * FROM assets WHERE id=?", r.params.id);
        site(c, a.site_id);
        const iid = id();
        const wid =
          b.result === "fail"
            ? createOrder(c, a.site_id, {
                assetId: a.id,
                title: `Correct failed inspection: ${a.name}`,
                description: b.notes,
                priority: "high",
                dueDate: b.dueDate,
                estimatedHours: 1,
              })
            : null;
        db.prepare(
          "INSERT INTO inspections(id,asset_id,actor_id,result,notes,work_order_id) VALUES (?,?,?,?,?,?)",
        ).run(iid, a.id, c.user.id, b.result, b.notes, wid);
        audit(c, a.site_id, "inspection", iid, b.result);
        return { id: iid, workOrderId: wid };
      })();
    }),
  );
}
