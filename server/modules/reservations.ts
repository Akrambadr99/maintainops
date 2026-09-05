import type { Express } from "express";
import type { DB } from "../db/database";
import { z } from "zod";
import { positive } from "../../shared/validation";
import {
  endpoint,
  one,
  editable,
  site,
  id,
  audit,
  Problem,
  type Context,
} from "../core";
import { available } from "./parts";
export function reserve(
  c: Context,
  wid: string,
  partId: string,
  quantity: number,
) {
  return c.db.transaction(() => {
    const w = one(c.db, "SELECT * FROM work_orders WHERE id=?", wid);
    editable(c, w);
    const p = available(c, partId);
    site(c, p.site_id);
    if (w.site_id !== p.site_id)
      throw new Problem(400, "Parts must belong to the work order site");
    if (p.available < quantity)
      throw new Problem(409, "Insufficient available stock");
    const requirement = c.db
      .prepare(
        "SELECT quantity FROM work_materials WHERE work_order_id=? AND part_id=?",
      )
      .get(wid, partId) as { quantity: number } | undefined;
    if (requirement) {
      const held = one(
        c.db,
        "SELECT COALESCE(sum(quantity),0) AS n FROM reservations WHERE work_order_id=? AND part_id=? AND status='reserved'",
        wid,
        partId,
      ).n;
      if (held + quantity > requirement.quantity)
        throw new Problem(409, "Reservation exceeds required quantity");
    }
    const rid = id();
    c.db
      .prepare(
        "INSERT INTO reservations(id,work_order_id,part_id,quantity) VALUES (?,?,?,?)",
      )
      .run(rid, wid, partId, positive.parse(quantity));
    audit(c, w.site_id, "work_order", wid, "parts_reserved", {
      partId,
      quantity,
    });
    return { id: rid };
  })();
}
export function reservations(app: Express, db: DB) {
  app.post(
    "/api/work-orders/:id/reservations",
    endpoint(db, (c, r) => {
      const b = z
        .object({ partId: z.string(), quantity: positive })
        .parse(r.body);
      return reserve(c, String(r.params.id), b.partId, b.quantity);
    }),
  );
  app.delete(
    "/api/reservations/:id",
    endpoint(db, (c, r) => {
      return db.transaction(() => {
        const rs = one(
          db,
          "SELECT * FROM reservations WHERE id=?",
          r.params.id,
        );
        const w = one(
          db,
          "SELECT * FROM work_orders WHERE id=?",
          rs.work_order_id,
        );
        editable(c, w);
        if (rs.status !== "reserved")
          throw new Problem(409, "Reservation is no longer active");
        db.prepare("UPDATE reservations SET status='released' WHERE id=?").run(
          rs.id,
        );
        audit(c, w.site_id, "work_order", w.id, "parts_released");
        return { ok: true };
      })();
    }),
  );
}
