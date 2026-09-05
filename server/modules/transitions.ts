import type { Express } from "express";
import type { DB } from "../db/database";
import { z } from "zod";
import { revision } from "../../shared/validation";
import { requireMaterials } from "./material-planning";
import {
  endpoint,
  one,
  rows,
  editable,
  version,
  audit,
  id,
  Problem,
  type Context,
} from "../core";
const allowed: Record<string, string[]> = {
  open: ["in_progress", "cancelled"],
  in_progress: ["blocked", "completed", "cancelled"],
  blocked: ["in_progress", "cancelled"],
};
export function transition(
  c: Context,
  wid: string,
  next: string,
  expected: number,
  note: string,
) {
  return c.db.transaction(() => {
    const w = one(c.db, "SELECT * FROM work_orders WHERE id=?", wid);
    editable(c, w);
    version(w, expected);
    if (!allowed[w.status]?.includes(next))
      throw new Problem(409, "Invalid lifecycle transition");
    if (next === "completed") {
      requireMaterials(c.db, wid);
      if (note.trim().length < 5)
        throw new Problem(400, "Describe the completed maintenance");
      if (
        c.db
          .prepare(
            "SELECT 1 FROM checklist_items WHERE work_order_id=? AND required=1 AND done=0",
          )
          .get(wid)
      )
        throw new Problem(409, "Complete all required checklist items");
      for (const r of rows(
        c.db,
        "SELECT * FROM reservations WHERE work_order_id=? AND status='reserved'",
        wid,
      )) {
        const changed = c.db
          .prepare(
            "UPDATE parts SET on_hand=on_hand-? WHERE id=? AND on_hand>=?",
          )
          .run(r.quantity, r.part_id, r.quantity);
        if (!changed.changes)
          throw new Problem(409, "Reserved stock is no longer available");
        c.db
          .prepare(
            "INSERT INTO stock_movements(id,part_id,quantity,reason,work_order_id,actor_id,unit_cost) VALUES (?,?,?,?,?,?,?)",
          )
          .run(
            id(),
            r.part_id,
            -r.quantity,
            "Maintenance consumption",
            wid,
            c.user.id,
            one(c.db, "SELECT unit_cost FROM parts WHERE id=?", r.part_id)
              .unit_cost,
          );
      }
      c.db
        .prepare(
          "UPDATE reservations SET status='consumed' WHERE work_order_id=? AND status='reserved'",
        )
        .run(wid);
      c.db
        .prepare(
          "INSERT INTO asset_history(id,asset_id,work_order_id,summary) VALUES (?,?,?,?)",
        )
        .run(id(), w.asset_id, wid, note.trim());
    }
    if (next === "cancelled")
      c.db
        .prepare(
          "UPDATE reservations SET status='released' WHERE work_order_id=? AND status='reserved'",
        )
        .run(wid);
    c.db
      .prepare(
        "UPDATE work_orders SET status=?,completion_note=?,completed_at=CASE WHEN ?='completed' THEN CURRENT_TIMESTAMP ELSE NULL END,version=version+1 WHERE id=?",
      )
      .run(next, next === "completed" ? note.trim() : null, next, wid);
    if (["completed", "cancelled"].includes(next))
      c.db.prepare("DELETE FROM bookings WHERE work_order_id=?").run(wid);
    audit(c, w.site_id, "work_order", wid, next);
    return { ok: true };
  })();
}
export function transitions(app: Express, db: DB) {
  app.post(
    "/api/work-orders/:id/transition",
    endpoint(db, (c, r) => {
      const b = z
        .object({
          status: z.enum(["in_progress", "blocked", "completed", "cancelled"]),
          version: revision,
          note: z.string().max(5000).default(""),
        })
        .parse(r.body);
      return transition(c, String(r.params.id), b.status, b.version, b.note);
    }),
  );
}
