import type { Express } from "express";
import type { DB } from "../db/database";
import { z } from "zod";
import { text, revision } from "../../shared/validation";
import { endpoint, permit, site, one, version, audit } from "../core";
export function teamManagement(app: Express, db: DB) {
  app.patch(
    "/api/teams/:id",
    endpoint(db, (c, r) => {
      permit(c, ["admin", "manager"]);
      const b = z.object({ name: text, version: revision }).parse(r.body);
      return db.transaction(() => {
        const t = one(db, "SELECT * FROM teams WHERE id=?", r.params.id);
        site(c, t.site_id);
        version(t, b.version);
        db.prepare("UPDATE teams SET name=?,version=version+1 WHERE id=?").run(
          b.name,
          t.id,
        );
        audit(c, t.site_id, "team", t.id, "renamed", {
          previous: t.name,
          name: b.name,
        });
        return { ok: true };
      })();
    }),
  );
  app.delete(
    "/api/teams/:id/members/:userId",
    endpoint(db, (c, r) => {
      permit(c, ["admin", "manager"]);
      const b = z.object({ version: revision }).parse(r.body);
      return db.transaction(() => {
        const t = one(db, "SELECT * FROM teams WHERE id=?", r.params.id);
        site(c, t.site_id);
        version(t, b.version);
        one(
          db,
          "SELECT * FROM team_members WHERE team_id=? AND user_id=?",
          t.id,
          r.params.userId,
        );
        db.prepare(
          "DELETE FROM team_members WHERE team_id=? AND user_id=?",
        ).run(t.id, r.params.userId);
        db.prepare("UPDATE teams SET version=version+1 WHERE id=?").run(t.id);
        audit(c, t.site_id, "team", t.id, "member_removed", {
          userId: r.params.userId,
        });
        return { ok: true };
      })();
    }),
  );
}
