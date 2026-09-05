import type { Express } from "express";
import type { DB } from "../db/database";
import { z } from "zod";
import { endpoint, site, permit, one, id, audit } from "../core";
export function comments(app: Express, db: DB) {
  app.post(
    "/api/work-orders/:id/comments",
    endpoint(db, (c, r) => {
      permit(c, ["admin", "manager", "technician"]);
      const b = z
        .object({ body: z.string().trim().min(1).max(5000) })
        .parse(r.body);
      return db.transaction(() => {
        const w = one(db, "SELECT * FROM work_orders WHERE id=?", r.params.id);
        site(c, w.site_id);
        const cid = id();
        db.prepare(
          "INSERT INTO comments(id,work_order_id,author_id,body) VALUES (?,?,?,?)",
        ).run(cid, w.id, c.user.id, b.body);
        if (w.assignee_id && w.assignee_id !== c.user.id)
          db.prepare(
            "INSERT INTO notifications(id,user_id,message,work_order_id) VALUES (?,?,?,?)",
          ).run(id(), w.assignee_id, `New comment on ${w.title}`, w.id);
        audit(c, w.site_id, "work_order", w.id, "commented");
        return { id: cid };
      })();
    }),
  );
}
