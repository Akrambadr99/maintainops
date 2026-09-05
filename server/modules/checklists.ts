import type { Express } from "express";
import type { DB } from "../db/database";
import { z } from "zod";
import { revision, text } from "../../shared/validation";
import { endpoint, one, editable, version, audit, id, permit } from "../core";
export function checklists(app: Express, db: DB) {
  app.post(
    "/api/work-orders/:id/checklist",
    endpoint(db, (c, r) => {
      permit(c, ["admin", "manager"]);
      const b = z.object({ label: text, version: revision }).parse(r.body);
      return db.transaction(() => {
        const w = one(db, "SELECT * FROM work_orders WHERE id=?", r.params.id);
        editable(c, w);
        version(w, b.version);
        db.prepare(
          "INSERT INTO checklist_items(id,work_order_id,label,position) VALUES (?,?,?,?)",
        ).run(
          id(),
          w.id,
          b.label,
          one(
            db,
            "SELECT COALESCE(max(position),0)+1 AS n FROM checklist_items WHERE work_order_id=?",
            w.id,
          ).n,
        );
        db.prepare("UPDATE work_orders SET version=version+1 WHERE id=?").run(
          w.id,
        );
        audit(c, w.site_id, "work_order", w.id, "checklist_added");
        return { ok: true };
      })();
    }),
  );
  app.patch(
    "/api/work-orders/:id/checklist/:itemId",
    endpoint(db, (c, r) => {
      const b = z
        .object({ done: z.boolean(), version: revision })
        .parse(r.body);
      return db.transaction(() => {
        const w = one(db, "SELECT * FROM work_orders WHERE id=?", r.params.id);
        editable(c, w);
        version(w, b.version);
        one(
          db,
          "SELECT id FROM checklist_items WHERE id=? AND work_order_id=?",
          r.params.itemId,
          w.id,
        );
        db.prepare("UPDATE checklist_items SET done=? WHERE id=?").run(
          Number(b.done),
          r.params.itemId,
        );
        db.prepare("UPDATE work_orders SET version=version+1 WHERE id=?").run(
          w.id,
        );
        audit(c, w.site_id, "work_order", w.id, "checklist_updated", {
          item: r.params.itemId,
          done: b.done,
        });
        return { ok: true };
      })();
    }),
  );
}
