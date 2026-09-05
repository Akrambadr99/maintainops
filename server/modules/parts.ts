import type { Express } from "express";
import type { DB } from "../db/database";
import { z } from "zod";
import { text } from "../../shared/validation";
import {
  endpoint,
  site,
  permit,
  rows,
  one,
  id,
  audit,
  Problem,
  type Context,
} from "../core";
export function available(c: Context, partId: string) {
  return one(
    c.db,
    "SELECT p.*,p.on_hand-COALESCE((SELECT sum(quantity) FROM reservations WHERE part_id=p.id AND status='reserved'),0) AS available FROM parts p WHERE p.id=?",
    partId,
  );
}
export function parts(app: Express, db: DB) {
  app.get(
    "/api/sites/:siteId/parts",
    endpoint(db, (c, r) => {
      site(c, String(r.params.siteId));
      return rows(
        db,
        "SELECT p.*,p.on_hand-COALESCE((SELECT sum(quantity) FROM reservations WHERE part_id=p.id AND status='reserved'),0) AS available FROM parts p WHERE p.site_id=? ORDER BY p.sku",
        r.params.siteId,
      );
    }),
  );
  app.post(
    "/api/sites/:siteId/parts",
    endpoint(db, (c, r) => {
      permit(c, ["admin", "manager"]);
      site(c, String(r.params.siteId));
      const b = z
        .object({
          sku: text,
          name: text,
          reorderPoint: z.number().int().min(0),
          unitCost: z.number().int().min(0),
        })
        .parse(r.body);
      const pid = id();
      db.prepare(
        "INSERT INTO parts(id,site_id,sku,name,reorder_point,unit_cost) VALUES (?,?,?,?,?,?)",
      ).run(pid, r.params.siteId, b.sku, b.name, b.reorderPoint, b.unitCost);
      audit(c, String(r.params.siteId), "part", pid, "created");
      return { id: pid };
    }),
  );
  app.post(
    "/api/parts/:id/adjust",
    endpoint(db, (c, r) => {
      permit(c, ["admin", "manager"]);
      const b = z
        .object({
          quantity: z
            .number()
            .int()
            .min(-1000000)
            .max(1000000)
            .refine((n) => n !== 0),
          reason: text,
        })
        .parse(r.body);
      return db.transaction(() => {
        const p = available(c, String(r.params.id));
        site(c, p.site_id);
        if (p.available + b.quantity < 0)
          throw new Problem(409, "Adjustment would consume reserved stock");
        db.prepare("UPDATE parts SET on_hand=on_hand+? WHERE id=?").run(
          b.quantity,
          p.id,
        );
        db.prepare(
          "INSERT INTO stock_movements(id,part_id,quantity,reason,actor_id) VALUES (?,?,?,?,?)",
        ).run(id(), p.id, b.quantity, b.reason, c.user.id);
        audit(c, p.site_id, "part", p.id, "adjusted", b);
        return { ok: true };
      })();
    }),
  );
  app.get(
    "/api/parts/:id/movements",
    endpoint(db, (c, r) => {
      const p = one(db, "SELECT * FROM parts WHERE id=?", r.params.id);
      site(c, p.site_id);
      return rows(
        db,
        "SELECT * FROM stock_movements WHERE part_id=? ORDER BY created_at DESC,id DESC",
        p.id,
      );
    }),
  );
}
