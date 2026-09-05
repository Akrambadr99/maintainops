import type { Express } from "express";
import type { DB } from "../db/database";
import { z } from "zod";
import { text, positive } from "../../shared/validation";
import { endpoint, site, permit, one, rows, id, audit } from "../core";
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
      db.prepare("INSERT INTO suppliers VALUES (?,?,?,?,?)").run(
        sid,
        c.user.org_id,
        b.name,
        b.email,
        b.leadDays,
      );
      return { id: sid };
    }),
  );
  app.get(
    "/api/sites/:siteId/purchases",
    endpoint(db, (c, r) => {
      site(c, String(r.params.siteId));
      return rows(
        db,
        "SELECT p.*,s.name AS supplier,u.name AS requester FROM purchase_requests p JOIN suppliers s ON s.id=p.supplier_id JOIN users u ON u.id=p.requested_by WHERE p.site_id=? ORDER BY p.created_at DESC,p.id DESC",
        r.params.siteId,
      ).map((p) => ({
        ...p,
        lines: rows(
          db,
          "SELECT l.*,pt.name AS part FROM purchase_lines l JOIN parts pt ON pt.id=l.part_id WHERE request_id=? ORDER BY l.id",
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
      const b = z
        .object({
          supplierId: text,
          lines: z
            .array(
              z.object({
                partId: text,
                quantity: positive,
                unitCost: z.number().int().min(0).max(100000000),
              }),
            )
            .min(1)
            .max(100),
        })
        .parse(r.body);
      return db.transaction(() => {
        one(
          db,
          "SELECT id FROM suppliers WHERE id=? AND org_id=?",
          b.supplierId,
          c.user.org_id,
        );
        const pid = id();
        db.prepare(
          "INSERT INTO purchase_requests(id,site_id,supplier_id,requested_by) VALUES (?,?,?,?)",
        ).run(pid, sid, b.supplierId, c.user.id);
        for (const l of b.lines) {
          one(
            db,
            "SELECT id FROM parts WHERE id=? AND site_id=?",
            l.partId,
            sid,
          );
          db.prepare(
            "INSERT INTO purchase_lines(id,request_id,part_id,quantity,unit_cost) VALUES (?,?,?,?,?)",
          ).run(id(), pid, l.partId, l.quantity, l.unitCost);
        }
        audit(c, sid, "purchase", pid, "created");
        return { id: pid };
      })();
    }),
  );
}
