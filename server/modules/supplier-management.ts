import type { Express } from "express";
import type { DB } from "../db/database";
import { z } from "zod";
import { text, revision } from "../../shared/validation";
import { endpoint, permit, one, rows, version, id } from "../core";
export function supplierManagement(app: Express, db: DB) {
  app.get(
    "/api/suppliers/:id/history",
    endpoint(db, (c, r) => {
      const s = one(
        db,
        "SELECT * FROM suppliers WHERE id=? AND org_id=?",
        r.params.id,
        c.user.org_id,
      );
      return rows(
        db,
        "SELECT e.*,u.name AS actor FROM supplier_events e JOIN users u ON u.id=e.actor_id WHERE supplier_id=? ORDER BY e.created_at DESC,e.id DESC",
        s.id,
      ).map((e) => ({ ...e, details: JSON.parse(e.details) }));
    }),
  );
  app.patch(
    "/api/suppliers/:id",
    endpoint(db, (c, r) => {
      permit(c, ["admin", "manager"]);
      const b = z
        .object({
          name: text,
          email: z.email(),
          leadDays: z.number().int().min(0).max(365),
          active: z.boolean(),
          version: revision,
        })
        .parse(r.body);
      return db.transaction(() => {
        const s = one(
          db,
          "SELECT * FROM suppliers WHERE id=? AND org_id=?",
          r.params.id,
          c.user.org_id,
        );
        version(s, b.version);
        db.prepare(
          "UPDATE suppliers SET name=?,email=?,lead_days=?,active=?,version=version+1 WHERE id=?",
        ).run(b.name, b.email, b.leadDays, Number(b.active), s.id);
        db.prepare(
          "INSERT INTO supplier_events(id,supplier_id,actor_id,details) VALUES (?,?,?,?)",
        ).run(
          id(),
          s.id,
          c.user.id,
          JSON.stringify({
            previous: {
              name: s.name,
              email: s.email,
              leadDays: s.lead_days,
              active: !!s.active,
            },
            next: {
              name: b.name,
              email: b.email,
              leadDays: b.leadDays,
              active: b.active,
            },
          }),
        );
        return { ok: true };
      })();
    }),
  );
}
