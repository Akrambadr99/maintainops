import type { Express } from "express";
import type { DB } from "../db/database";
import { z } from "zod";
import { endpoint, rows, one, id } from "../core";
export function views(app: Express, db: DB) {
  app.get(
    "/api/views",
    endpoint(db, (c) =>
      rows(
        db,
        "SELECT * FROM saved_views WHERE user_id=? ORDER BY name",
        c.user.id,
      ).map((v) => ({ ...v, filters: JSON.parse(v.filters) })),
    ),
  );
  app.post(
    "/api/views",
    endpoint(db, (c, r) => {
      const b = z
        .object({
          name: z.string().trim().min(1).max(80),
          module: z.enum(["assets", "work-orders"]),
          filters: z.object({
            q: z.string().max(100).default(""),
            status: z
              .enum([
                "",
                "open",
                "in_progress",
                "blocked",
                "completed",
                "cancelled",
              ])
              .default(""),
          }),
        })
        .parse(r.body);
      const vid = id();
      db.prepare("INSERT INTO saved_views VALUES (?,?,?,?,?)").run(
        vid,
        c.user.id,
        b.name,
        b.module,
        JSON.stringify(b.filters),
      );
      return { id: vid };
    }),
  );
  app.delete(
    "/api/views/:id",
    endpoint(db, (c, r) => {
      one(
        db,
        "SELECT id FROM saved_views WHERE id=? AND user_id=?",
        r.params.id,
        c.user.id,
      );
      db.prepare("DELETE FROM saved_views WHERE id=?").run(r.params.id);
    }),
  );
}
