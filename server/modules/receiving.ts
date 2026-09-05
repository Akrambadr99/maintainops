import type { Express } from "express";
import type { DB } from "../db/database";
import { z } from "zod";
import { positive, revision } from "../../shared/validation";
import {
  endpoint,
  permit,
  site,
  one,
  version,
  id,
  audit,
  Problem,
} from "../core";
export function receiving(app: Express, db: DB) {
  app.post(
    "/api/purchases/:id/receive",
    endpoint(db, (c, r) => {
      permit(c, ["admin", "manager"]);
      const b = z
        .object({ lineId: z.string(), quantity: positive, version: revision })
        .parse(r.body);
      return db.transaction(() => {
        const p = one(
          db,
          "SELECT * FROM purchase_requests WHERE id=?",
          r.params.id,
        );
        site(c, p.site_id);
        version(p, b.version);
        if (p.status !== "approved")
          throw new Problem(409, "Only approved requests can be received");
        const l = one(
          db,
          "SELECT * FROM purchase_lines WHERE id=? AND request_id=?",
          b.lineId,
          p.id,
        );
        if (l.received + b.quantity > l.quantity)
          throw new Problem(409, "Receipt exceeds outstanding quantity");
        db.prepare(
          "UPDATE purchase_lines SET received=received+? WHERE id=?",
        ).run(b.quantity, l.id);
        db.prepare("UPDATE parts SET on_hand=on_hand+? WHERE id=?").run(
          b.quantity,
          l.part_id,
        );
        db.prepare(
          "INSERT INTO receipts(id,line_id,quantity,actor_id) VALUES (?,?,?,?)",
        ).run(id(), l.id, b.quantity, c.user.id);
        db.prepare(
          "INSERT INTO stock_movements(id,part_id,quantity,reason,actor_id) VALUES (?,?,?,?,?)",
        ).run(
          id(),
          l.part_id,
          b.quantity,
          `Purchase receipt ${p.id}`,
          c.user.id,
        );
        const remaining = db
          .prepare(
            "SELECT 1 FROM purchase_lines WHERE request_id=? AND received<quantity",
          )
          .get(p.id);
        db.prepare(
          "UPDATE purchase_requests SET version=version+1,status=? WHERE id=?",
        ).run(remaining ? "approved" : "received", p.id);
        audit(c, p.site_id, "purchase", p.id, "received", {
          quantity: b.quantity,
          line: l.id,
        });
        return { ok: true };
      })();
    }),
  );
}
