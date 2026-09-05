import type { Express } from "express";
import type { DB } from "../db/database";
import { z } from "zod";
import { revision } from "../../shared/validation";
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
export function approvals(app: Express, db: DB) {
  app.post(
    "/api/purchases/:id/decision",
    endpoint(db, (c, r) => {
      permit(c, ["admin", "manager"]);
      const b = z
        .object({
          decision: z.enum(["submitted", "approved", "rejected"]),
          version: revision,
          note: z.string().trim().min(3).max(1000),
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
        if (b.decision === "submitted") {
          if (
            !one(db, "SELECT active FROM suppliers WHERE id=?", p.supplier_id)
              .active
          )
            throw new Problem(
              409,
              "Choose an active supplier before submitting this draft",
            );
          if (p.status !== "draft")
            throw new Problem(409, "Only drafts can be submitted");
        } else {
          if (p.status !== "submitted")
            throw new Problem(409, "Only submitted requests can be reviewed");
          if (p.requested_by === c.user.id)
            throw new Problem(
              403,
              "A different manager must review this request",
            );
        }
        db.prepare(
          "UPDATE purchase_requests SET status=?,version=version+1 WHERE id=?",
        ).run(b.decision, p.id);
        db.prepare(
          "INSERT INTO approvals(id,request_id,actor_id,decision,note) VALUES (?,?,?,?,?)",
        ).run(id(), p.id, c.user.id, b.decision, b.note);
        audit(c, p.site_id, "purchase", p.id, b.decision);
        return { ok: true };
      })();
    }),
  );
}
