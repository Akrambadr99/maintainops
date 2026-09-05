import type { Express } from "express";
import type { DB } from "../db/database";
import { z } from "zod";
import { text, revision, positive } from "../../shared/validation";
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
import { available } from "./parts";
export function purchaseReturns(app: Express, db: DB) {
  app.post(
    "/api/purchases/:id/return",
    endpoint(db, (c, r) => {
      permit(c, ["admin", "manager"]);
      const b = z
        .object({
          lineId: text,
          quantity: positive,
          reason: text,
          version: revision,
        })
        .parse(r.body);
      return db.transaction(() => {
        const p = one(
          db,
          "SELECT * FROM purchase_requests WHERE id=?",
          r.params.id,
        );
        site(c, p.site_id);
        version(p, b.version);
        if (!["approved", "received"].includes(p.status))
          throw new Problem(409, "Only approved receipts can be returned");
        const l = one(
            db,
            "SELECT * FROM purchase_lines WHERE id=? AND request_id=?",
            b.lineId,
            p.id,
          ),
          stock = available(c, l.part_id);
        if (b.quantity > l.received)
          throw new Problem(409, "Return exceeds retained received quantity");
        if (b.quantity > stock.available)
          throw new Problem(
            409,
            "Return would remove reserved or unavailable stock",
          );
        const rid = id();
        db.prepare(
          "INSERT INTO purchase_returns(id,line_id,quantity,reason,actor_id) VALUES (?,?,?,?,?)",
        ).run(rid, l.id, b.quantity, b.reason, c.user.id);
        db.prepare(
          "UPDATE purchase_lines SET received=received-? WHERE id=?",
        ).run(b.quantity, l.id);
        db.prepare("UPDATE parts SET on_hand=on_hand-? WHERE id=?").run(
          b.quantity,
          l.part_id,
        );
        db.prepare(
          "INSERT INTO stock_movements(id,part_id,quantity,reason,actor_id) VALUES (?,?,?,?,?)",
        ).run(
          id(),
          l.part_id,
          -b.quantity,
          `Purchase return ${p.id}: ${b.reason}`,
          c.user.id,
        );
        db.prepare(
          "UPDATE purchase_requests SET status='approved',version=version+1 WHERE id=?",
        ).run(p.id);
        audit(c, p.site_id, "purchase", p.id, "returned_for_replacement", {
          returnId: rid,
          lineId: l.id,
          quantity: b.quantity,
          reason: b.reason,
        });
        return { id: rid };
      })();
    }),
  );
}
