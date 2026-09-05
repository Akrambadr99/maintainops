import type { Express } from "express";
import type { DB } from "../db/database";
import { z } from "zod";
import { text, revision, positive } from "../../shared/validation";
import {
  endpoint,
  permit,
  site,
  one,
  rows,
  id,
  audit,
  Problem,
  version,
} from "../core";
import { available } from "./parts";
export function stockControl(app: Express, db: DB) {
  app.get(
    "/api/parts/:id/counts",
    endpoint(db, (c, r) => {
      const p = one(db, "SELECT * FROM parts WHERE id=?", r.params.id);
      site(c, p.site_id);
      return rows(
        db,
        "SELECT s.*,u.name AS actor FROM stock_counts s JOIN users u ON u.id=s.actor_id WHERE part_id=? ORDER BY s.created_at DESC,s.id DESC",
        p.id,
      );
    }),
  );
  app.post(
    "/api/parts/:id/count",
    endpoint(db, (c, r) => {
      permit(c, ["admin", "manager"]);
      const b = z
        .object({
          countedQuantity: z.number().int().min(0).max(1000000),
          stockVersion: revision,
          reason: text,
          requestKey: z.uuid(),
        })
        .parse(r.body);
      return db.transaction(() => {
        const p = available(c, String(r.params.id));
        site(c, p.site_id);
        const prior = db
          .prepare(
            "SELECT * FROM stock_counts WHERE part_id=? AND actor_id=? AND request_key=?",
          )
          .get(p.id, c.user.id, b.requestKey) as
          Record<string, unknown> | undefined;
        if (prior) {
          if (
            prior.counted_quantity !== b.countedQuantity ||
            prior.reason !== b.reason
          )
            throw new Problem(
              409,
              "Submission key already used for another count",
            );
          return { id: prior.id };
        }
        version({ version: p.stock_version }, b.stockVersion);
        const reserved = p.on_hand - p.available;
        if (b.countedQuantity < reserved)
          throw new Problem(
            409,
            "Count is below reserved stock. Reconcile work reservations before applying this count.",
          );
        const cid = id(),
          delta = b.countedQuantity - p.on_hand;
        db.prepare(
          "INSERT INTO stock_counts(id,part_id,before_quantity,counted_quantity,reason,actor_id,request_key) VALUES (?,?,?,?,?,?,?)",
        ).run(
          cid,
          p.id,
          p.on_hand,
          b.countedQuantity,
          b.reason,
          c.user.id,
          b.requestKey,
        );
        db.prepare("UPDATE parts SET on_hand=? WHERE id=?").run(
          b.countedQuantity,
          p.id,
        );
        if (delta)
          db.prepare(
            "INSERT INTO stock_movements(id,part_id,quantity,reason,actor_id) VALUES (?,?,?,?,?)",
          ).run(id(), p.id, delta, `Physical count: ${b.reason}`, c.user.id);
        audit(c, p.site_id, "part", p.id, "counted", {
          countId: cid,
          before: p.on_hand,
          counted: b.countedQuantity,
          variance: delta,
        });
        return { id: cid };
      })();
    }),
  );
  app.post(
    "/api/parts/:id/transfer",
    endpoint(db, (c, r) => {
      permit(c, ["admin", "manager"]);
      const b = z
        .object({
          targetSiteId: text,
          quantity: positive,
          stockVersion: revision,
          reason: text,
          requestKey: z.uuid(),
        })
        .parse(r.body);
      return db.transaction(() => {
        const p = available(c, String(r.params.id));
        site(c, p.site_id);
        site(c, b.targetSiteId);
        if (p.site_id === b.targetSiteId)
          throw new Problem(400, "Choose a different receiving site");
        const target = one(
          db,
          "SELECT * FROM parts WHERE site_id=? AND sku=?",
          b.targetSiteId,
          p.sku,
        );
        const prior = db
          .prepare(
            "SELECT * FROM stock_transfers WHERE source_part_id=? AND actor_id=? AND request_key=?",
          )
          .get(p.id, c.user.id, b.requestKey) as
          Record<string, unknown> | undefined;
        if (prior) {
          if (
            prior.target_part_id !== target.id ||
            prior.quantity !== b.quantity ||
            prior.reason !== b.reason
          )
            throw new Problem(
              409,
              "Submission key already used for another transfer",
            );
          return { id: prior.id };
        }
        version({ version: p.stock_version }, b.stockVersion);
        if (b.quantity > p.available)
          throw new Problem(409, "Transfer exceeds unreserved stock");
        const tid = id();
        db.prepare(
          "INSERT INTO stock_transfers(id,source_part_id,target_part_id,quantity,reason,actor_id,request_key) VALUES (?,?,?,?,?,?,?)",
        ).run(
          tid,
          p.id,
          target.id,
          b.quantity,
          b.reason,
          c.user.id,
          b.requestKey,
        );
        db.prepare("UPDATE parts SET on_hand=on_hand-? WHERE id=?").run(
          b.quantity,
          p.id,
        );
        db.prepare("UPDATE parts SET on_hand=on_hand+? WHERE id=?").run(
          b.quantity,
          target.id,
        );
        for (const [partId, sid, quantity] of [
          [p.id, p.site_id, -b.quantity],
          [target.id, target.site_id, b.quantity],
        ]) {
          db.prepare(
            "INSERT INTO stock_movements(id,part_id,quantity,reason,actor_id,transfer_id) VALUES (?,?,?,?,?,?)",
          ).run(
            id(),
            partId,
            quantity,
            `Site transfer: ${b.reason}`,
            c.user.id,
            tid,
          );
          audit(c, sid, "part", partId, "transferred", {
            transferId: tid,
            sourceSite: p.site_id,
            targetSite: b.targetSiteId,
            quantity,
          });
        }
        return { id: tid };
      })();
    }),
  );
}
