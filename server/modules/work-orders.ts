import type { Express } from "express";
import type { DB } from "../db/database";
import { z } from "zod";
import { materialSummary } from "./material-planning";
import { orderInput, pageQuery } from "../../shared/validation";
import {
  endpoint,
  one,
  rows,
  site,
  permit,
  id,
  audit,
  Problem,
  type Context,
} from "../core";
export function createOrder(
  c: Context,
  siteId: string,
  b: z.infer<typeof orderInput>,
) {
  site(c, siteId);
  const asset = one(
    c.db,
    "SELECT * FROM assets WHERE id=? AND site_id=?",
    b.assetId,
    siteId,
  );
  if (asset.status === "retired")
    throw new Problem(409, "Retired assets cannot receive work");
  const wid = id();
  c.db
    .prepare(
      "INSERT INTO work_orders(id,site_id,asset_id,title,description,priority,due_date,estimated_hours) VALUES (?,?,?,?,?,?,?,?)",
    )
    .run(
      wid,
      siteId,
      b.assetId,
      b.title,
      b.description,
      b.priority,
      b.dueDate,
      b.estimatedHours,
    );
  c.db
    .prepare(
      "INSERT INTO checklist_items(id,work_order_id,label) VALUES (?,?,?)",
    )
    .run(id(), wid, "Verify equipment is safe to return to service");
  audit(c, siteId, "work_order", wid, "created");
  return wid;
}
export function workOrders(app: Express, db: DB) {
  app.get(
    "/api/sites/:siteId/work-orders",
    endpoint(db, (c, r) => {
      site(c, String(r.params.siteId));
      const q = pageQuery(r.query);
      const status = z
        .enum(["", "open", "in_progress", "blocked", "completed", "cancelled"])
        .default("")
        .parse(r.query.status);
      const args = [r.params.siteId, `%${q.q}%`, status, status];
      return {
        items: rows(
          db,
          `SELECT w.*,a.name AS asset,u.name AS assignee FROM work_orders w JOIN assets a ON a.id=w.asset_id LEFT JOIN users u ON u.id=w.assignee_id WHERE w.site_id=? AND w.title LIKE ? AND (?='' OR w.status=?) ORDER BY w.due_date,w.id LIMIT ? OFFSET ?`,
          ...args,
          q.limit,
          (q.page - 1) * q.limit,
        ),
        total: one(
          db,
          `SELECT count(*) AS n FROM work_orders w WHERE w.site_id=? AND w.title LIKE ? AND (?='' OR w.status=?)`,
          ...args,
        ).n,
      };
    }),
  );
  app.post(
    "/api/sites/:siteId/work-orders",
    endpoint(db, (c, r) => {
      permit(c, ["admin", "manager"]);
      return db.transaction(() => ({
        id: createOrder(c, String(r.params.siteId), orderInput.parse(r.body)),
      }))();
    }),
  );
  app.get(
    "/api/work-orders/:id",
    endpoint(db, (c, r) => {
      const w = one(
        db,
        "SELECT w.*,a.name AS asset FROM work_orders w JOIN assets a ON a.id=w.asset_id WHERE w.id=?",
        r.params.id,
      );
      site(c, w.site_id);
      return {
        ...w,
        inspections: rows(
          db,
          "SELECT i.id,i.result,i.notes,i.procedure_snapshot,i.created_at,u.name AS actor FROM inspections i JOIN users u ON u.id=i.actor_id WHERE i.work_order_id=? ORDER BY i.created_at,i.id",
          w.id,
        ).map((i) => ({
          ...i,
          procedure_snapshot: i.procedure_snapshot
            ? JSON.parse(i.procedure_snapshot)
            : null,
        })),
        labor: rows(
          db,
          "SELECT l.*,u.name AS actor FROM work_labor l JOIN users u ON u.id=l.actor_id WHERE work_order_id=? ORDER BY l.created_at,l.id",
          w.id,
        ),
        incidents: rows(
          db,
          "SELECT i.id,i.title,i.status FROM incident_work_orders iw JOIN incidents i ON i.id=iw.incident_id WHERE iw.work_order_id=? ORDER BY i.created_at,i.id",
          w.id,
        ),
        procedure:
          db
            .prepare(
              "SELECT title,version,steps FROM work_procedures WHERE work_order_id=?",
            )
            .get(w.id) || null,
        materials: materialSummary(db, w.id),
        bookings: rows(
          db,
          "SELECT b.*,u.name AS technician FROM bookings b JOIN users u ON u.id=b.technician_id WHERE work_order_id=? ORDER BY starts_at,b.id",
          w.id,
        ),
        purchases: rows(
          db,
          "SELECT p.id,p.status,s.name AS supplier FROM purchase_requests p JOIN suppliers s ON s.id=p.supplier_id WHERE p.work_order_id=? ORDER BY p.created_at,p.id",
          w.id,
        ),
        checklist: rows(
          db,
          "SELECT * FROM checklist_items WHERE work_order_id=? ORDER BY position,id",
          w.id,
        ),
        reservations: rows(
          db,
          "SELECT r.*,p.name FROM reservations r JOIN parts p ON p.id=r.part_id WHERE r.work_order_id=? ORDER BY r.created_at,r.id",
          w.id,
        ),
        comments: rows(
          db,
          "SELECT c.*,u.name AS author FROM comments c JOIN users u ON u.id=c.author_id WHERE work_order_id=? ORDER BY c.created_at,c.id",
          w.id,
        ),
        attachments: rows(
          db,
          "SELECT a.id,a.file_name,a.mime_type,a.byte_size,a.sha256,a.created_at,u.name AS uploaded_by,a.uploaded_by AS uploaded_by_id FROM work_attachments a JOIN users u ON u.id=a.uploaded_by WHERE a.work_order_id=? ORDER BY a.created_at,a.id",
          w.id,
        ),
      };
    }),
  );
}
