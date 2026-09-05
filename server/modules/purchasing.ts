import type { Express } from "express";
import type { DB } from "../db/database";
import { z } from "zod";
import { text, revision } from "../../shared/validation";
import {
  endpoint,
  site,
  permit,
  one,
  rows,
  id,
  audit,
  version,
  Problem,
} from "../core";
import { purchaseInput, writePurchaseLines } from "./purchase-drafts";
export function purchasing(app: Express, db: DB) {
  app.get(
    "/api/suppliers",
    endpoint(db, (c) =>
      rows(
        db,
        "SELECT * FROM suppliers WHERE org_id=? ORDER BY name",
        c.user.org_id,
      ),
    ),
  );
  app.post(
    "/api/suppliers",
    endpoint(db, (c, r) => {
      permit(c, ["admin", "manager"]);
      const b = z
        .object({
          name: text,
          email: z.email(),
          leadDays: z.number().int().min(0).max(365),
        })
        .parse(r.body);
      const sid = id();
      db.prepare(
        "INSERT INTO suppliers(id,org_id,name,email,lead_days) VALUES (?,?,?,?,?)",
      ).run(sid, c.user.org_id, b.name, b.email, b.leadDays);
      return { id: sid };
    }),
  );
  app.get(
    "/api/sites/:siteId/purchases",
    endpoint(db, (c, r) => {
      site(c, String(r.params.siteId));
      return rows(
        db,
        "SELECT p.*,s.name AS supplier,u.name AS requester,w.title AS work_title,w.status AS work_status FROM purchase_requests p JOIN suppliers s ON s.id=p.supplier_id JOIN users u ON u.id=p.requested_by LEFT JOIN work_orders w ON w.id=p.work_order_id WHERE p.site_id=? ORDER BY p.created_at DESC,p.id DESC",
        r.params.siteId,
      ).map((p) => ({
        ...p,
        lines: rows(
          db,
          "SELECT l.*,pt.name AS part FROM purchase_lines l JOIN parts pt ON pt.id=l.part_id WHERE request_id=? ORDER BY l.position,l.id",
          p.id,
        ),
        receipts: rows(
          db,
          "SELECT r.*,u.name AS actor,pt.name AS part FROM receipts r JOIN purchase_lines l ON l.id=r.line_id JOIN parts pt ON pt.id=l.part_id JOIN users u ON u.id=r.actor_id WHERE l.request_id=? ORDER BY r.created_at,r.id",
          p.id,
        ),
        returns: rows(
          db,
          "SELECT r.*,u.name AS actor,pt.name AS part FROM purchase_returns r JOIN purchase_lines l ON l.id=r.line_id JOIN parts pt ON pt.id=l.part_id JOIN users u ON u.id=r.actor_id WHERE l.request_id=? ORDER BY r.created_at,r.id",
          p.id,
        ),
        approvals: rows(
          db,
          "SELECT a.*,u.name AS actor FROM approvals a JOIN users u ON u.id=a.actor_id WHERE request_id=? ORDER BY created_at,id",
          p.id,
        ),
      }));
    }),
  );
  app.post(
    "/api/sites/:siteId/purchases",
    endpoint(db, (c, r) => {
      permit(c, ["admin", "manager"]);
      const sid = String(r.params.siteId);
      site(c, sid);
      const b = purchaseInput.parse(r.body);
      return db.transaction(() => {
        one(
          db,
          "SELECT id FROM suppliers WHERE id=? AND org_id=?",
          b.supplierId,
          c.user.org_id,
        );
        const pid = id();
        db.prepare(
          "INSERT INTO purchase_requests(id,site_id,supplier_id,requested_by,work_order_id) VALUES (?,?,?,?,?)",
        ).run(pid, sid, b.supplierId, c.user.id, b.workOrderId);
        writePurchaseLines(c, sid, pid, b);
        audit(c, sid, "purchase", pid, "created");
        return { id: pid };
      })();
    }),
  );
  app.patch(
    "/api/purchases/:id",
    endpoint(db, (c, r) => {
      permit(c, ["admin", "manager"]);
      const b = purchaseInput.parse(r.body),
        expected = revision.parse(r.body.version);
      return db.transaction(() => {
        const p = one(
          db,
          "SELECT * FROM purchase_requests WHERE id=?",
          r.params.id,
        );
        site(c, p.site_id);
        version(p, expected);
        if (p.status !== "draft")
          throw new Problem(409, "Only drafts can be edited");
        db.prepare("DELETE FROM purchase_lines WHERE request_id=?").run(p.id);
        writePurchaseLines(c, p.site_id, p.id, b);
        db.prepare(
          "UPDATE purchase_requests SET supplier_id=?,work_order_id=?,version=version+1 WHERE id=?",
        ).run(b.supplierId, b.workOrderId, p.id);
        audit(c, p.site_id, "purchase", p.id, "draft_updated");
        return { ok: true };
      })();
    }),
  );
}
