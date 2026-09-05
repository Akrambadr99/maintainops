import type { Express } from "express";
import type { DB } from "../db/database";
import { endpoint, site, rows, one } from "../core";
export function reports(app: Express, db: DB) {
  app.get(
    "/api/sites/:siteId/reports",
    endpoint(db, (c, r) => {
      site(c, String(r.params.siteId));
      const sid = r.params.siteId;
      return {
        work: rows(
          db,
          "SELECT status,count(*) AS count FROM work_orders WHERE site_id=? GROUP BY status",
          sid,
        ),
        overdue: one(
          db,
          "SELECT count(*) AS count FROM work_orders WHERE site_id=? AND status NOT IN ('completed','cancelled') AND due_date<date('now')",
          sid,
        ).count,
        lowStock: rows(
          db,
          "SELECT p.*,on_hand-COALESCE((SELECT sum(quantity) FROM reservations WHERE part_id=p.id AND status='reserved'),0) AS available FROM parts p WHERE site_id=? AND available<=reorder_point ORDER BY available,sku",
          sid,
        ),
        workload: rows(
          db,
          "SELECT u.name,count(w.id) AS orders,COALESCE(sum(w.estimated_hours),0) AS hours FROM users u JOIN user_sites s ON s.user_id=u.id LEFT JOIN work_orders w ON w.assignee_id=u.id AND w.site_id=s.site_id AND w.status NOT IN ('completed','cancelled') WHERE s.site_id=? GROUP BY u.id ORDER BY hours DESC,u.name",
          sid,
        ),
        consumption: rows(
          db,
          "SELECT p.name,-sum(m.quantity) AS consumed FROM stock_movements m JOIN parts p ON p.id=m.part_id WHERE p.site_id=? AND m.work_order_id IS NOT NULL GROUP BY p.id ORDER BY consumed DESC",
          sid,
        ),
      };
    }),
  );
}
