import type { Express } from "express";
import type { DB } from "../db/database";
import { z } from "zod";
import { revision } from "../../shared/validation";
import {
  endpoint,
  one,
  rows,
  editable,
  permit,
  version,
  id,
  audit,
  Problem,
} from "../core";
import { available } from "./parts";

export function materialSummary(db: DB, wid: string) {
  return rows(
    db,
    `SELECT m.part_id AS id,m.part_id,m.quantity AS required,p.name,p.on_hand,
    p.on_hand-COALESCE((SELECT sum(quantity) FROM reservations WHERE part_id=p.id AND status='reserved'),0) AS available,
    COALESCE((SELECT sum(quantity) FROM reservations WHERE part_id=p.id AND work_order_id=m.work_order_id AND status='reserved'),0) AS reserved,
    COALESCE((SELECT sum(quantity) FROM reservations WHERE part_id=p.id AND work_order_id=m.work_order_id AND status='consumed'),0) AS consumed
    FROM work_materials m JOIN parts p ON p.id=m.part_id WHERE m.work_order_id=? ORDER BY p.name,p.id`,
    wid,
  );
}
export function requireMaterials(db: DB, wid: string) {
  if (materialSummary(db, wid).some((m) => m.reserved < m.required))
    throw new Problem(
      409,
      "Reserve all required materials before completing work",
      "MATERIALS_NOT_READY",
    );
}
export function materialPlanning(app: Express, db: DB) {
  app.put(
    "/api/work-orders/:id/materials/:partId",
    endpoint(db, (c, r) => {
      permit(c, ["admin", "manager"]);
      const b = z
        .object({
          quantity: z.number().int().min(0).max(1000000),
          version: revision,
        })
        .parse(r.body);
      return db.transaction(() => {
        const w = one(db, "SELECT * FROM work_orders WHERE id=?", r.params.id);
        editable(c, w);
        version(w, b.version);
        one(
          db,
          "SELECT id FROM parts WHERE id=? AND site_id=?",
          r.params.partId,
          w.site_id,
        );
        const held = one(
          db,
          "SELECT COALESCE(sum(quantity),0) AS n FROM reservations WHERE work_order_id=? AND part_id=? AND status='reserved'",
          w.id,
          r.params.partId,
        ).n;
        if (b.quantity < held)
          throw new Problem(
            409,
            "Release excess reservations before reducing the requirement",
          );
        if (b.quantity === 0)
          db.prepare(
            "DELETE FROM work_materials WHERE work_order_id=? AND part_id=?",
          ).run(w.id, r.params.partId);
        else
          db.prepare(
            "INSERT INTO work_materials VALUES (?,?,?) ON CONFLICT(work_order_id,part_id) DO UPDATE SET quantity=excluded.quantity",
          ).run(w.id, r.params.partId, b.quantity);
        db.prepare("UPDATE work_orders SET version=version+1 WHERE id=?").run(
          w.id,
        );
        audit(
          c,
          w.site_id,
          "work_order",
          w.id,
          "material_requirement_changed",
          { partId: r.params.partId, quantity: b.quantity },
        );
        return { ok: true };
      })();
    }),
  );
  app.put(
    "/api/work-orders/:id/materials/:partId/reservation",
    endpoint(db, (c, r) => {
      const b = z
        .object({
          quantity: z.number().int().min(0).max(1000000),
          version: revision,
        })
        .parse(r.body);
      return db.transaction(() => {
        const w = one(db, "SELECT * FROM work_orders WHERE id=?", r.params.id);
        editable(c, w);
        version(w, b.version);
        const m = one(
          db,
          "SELECT quantity FROM work_materials WHERE work_order_id=? AND part_id=?",
          w.id,
          r.params.partId,
        );
        const p = available(c, String(r.params.partId));
        const held = one(
          db,
          "SELECT COALESCE(sum(quantity),0) AS n FROM reservations WHERE work_order_id=? AND part_id=? AND status='reserved'",
          w.id,
          p.id,
        ).n;
        if (b.quantity > m.quantity)
          throw new Problem(409, "Reservation exceeds required quantity");
        if (b.quantity > p.available + held)
          throw new Problem(409, "Insufficient available stock");
        db.prepare(
          "UPDATE reservations SET status='released' WHERE work_order_id=? AND part_id=? AND status='reserved'",
        ).run(w.id, p.id);
        if (b.quantity)
          db.prepare(
            "INSERT INTO reservations(id,work_order_id,part_id,quantity) VALUES (?,?,?,?)",
          ).run(id(), w.id, p.id, b.quantity);
        db.prepare("UPDATE work_orders SET version=version+1 WHERE id=?").run(
          w.id,
        );
        audit(
          c,
          w.site_id,
          "work_order",
          w.id,
          "material_reservation_changed",
          { partId: p.id, quantity: b.quantity },
        );
        return { ok: true };
      })();
    }),
  );
}
