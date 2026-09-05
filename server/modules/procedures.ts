import type { Express } from "express";
import type { DB } from "../db/database";
import { z } from "zod";
import { text, revision } from "../../shared/validation";
import {
  endpoint,
  site,
  permit,
  one,
  rows,
  id,
  audit,
  version,
  type Context,
} from "../core";
const procedureInput = z.object({
  title: text,
  steps: z.array(text).min(1).max(100),
});
export function snapshotProcedure(
  c: Context,
  workId: string,
  siteId: string,
  procedureId: string,
) {
  const p = one(
    c.db,
    "SELECT * FROM procedures WHERE id=? AND site_id=?",
    procedureId,
    siteId,
  );
  c.db
    .prepare("INSERT INTO work_procedures VALUES (?,?,?,?,?)")
    .run(workId, p.id, p.title, p.version, p.steps);
  const steps = JSON.parse(p.steps) as string[];
  for (const [position, label] of steps.entries())
    c.db
      .prepare(
        "INSERT INTO checklist_items(id,work_order_id,label,position) VALUES (?,?,?,?)",
      )
      .run(id(), workId, label, position + 1);
}
export function procedures(app: Express, db: DB) {
  app.get(
    "/api/sites/:siteId/procedures",
    endpoint(db, (c, r) => {
      site(c, String(r.params.siteId));
      return rows(
        db,
        "SELECT * FROM procedures WHERE site_id=? ORDER BY title,id",
        r.params.siteId,
      ).map((p) => ({ ...p, steps: JSON.parse(p.steps) }));
    }),
  );
  app.post(
    "/api/sites/:siteId/procedures",
    endpoint(db, (c, r) => {
      permit(c, ["admin", "manager"]);
      const sid = String(r.params.siteId);
      site(c, sid);
      const b = procedureInput.parse(r.body);
      return db.transaction(() => {
        const pid = id();
        db.prepare(
          "INSERT INTO procedures(id,site_id,title,steps) VALUES (?,?,?,?)",
        ).run(pid, sid, b.title, JSON.stringify(b.steps));
        audit(c, sid, "procedure", pid, "created");
        return { id: pid };
      })();
    }),
  );
  app.patch(
    "/api/procedures/:id",
    endpoint(db, (c, r) => {
      permit(c, ["admin", "manager"]);
      const b = procedureInput.extend({ version: revision }).parse(r.body);
      return db.transaction(() => {
        const p = one(db, "SELECT * FROM procedures WHERE id=?", r.params.id);
        site(c, p.site_id);
        version(p, b.version);
        db.prepare(
          "UPDATE procedures SET title=?,steps=?,version=version+1 WHERE id=?",
        ).run(b.title, JSON.stringify(b.steps), p.id);
        audit(c, p.site_id, "procedure", p.id, "revised", {
          fromVersion: p.version,
          toVersion: p.version + 1,
        });
        return { ok: true };
      })();
    }),
  );
}
