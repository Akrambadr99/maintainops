import type { Express } from "express";
import type { DB } from "../db/database";
import { z } from "zod";
import { evaluateMeterRules } from "./meter-rules";
import { endpoint, permit, site, one, rows, id, audit, Problem } from "../core";
export function meters(app: Express, db: DB) {
  app.get(
    "/api/sites/:siteId/meters",
    endpoint(db, (c, r) => {
      site(c, String(r.params.siteId));
      return rows(
        db,
        "SELECT m.*,a.name AS asset FROM meter_readings m JOIN assets a ON a.id=m.asset_id WHERE a.site_id=? ORDER BY recorded_at DESC,m.id",
        r.params.siteId,
      );
    }),
  );
  app.post(
    "/api/assets/:id/meters",
    endpoint(db, (c, r) => {
      permit(c, ["admin", "manager", "technician"]);
      const b = z
        .object({
          value: z.number().finite().min(0).max(1e12),
          recordedAt: z.iso.datetime(),
        })
        .parse(r.body);
      return db.transaction(() => {
        const a = one(db, "SELECT * FROM assets WHERE id=?", r.params.id);
        site(c, a.site_id);
        if (a.status === "retired")
          throw new Problem(409, "Retired assets cannot receive new readings");
        const at = new Date(b.recordedAt).toISOString();
        if (Date.parse(at) > Date.now() + 60000)
          throw new Problem(400, "Reading cannot be in the future");
        if (
          db
            .prepare(
              "SELECT 1 FROM meter_readings WHERE asset_id=? AND ((recorded_at<? AND value>?) OR (recorded_at>? AND value<?))",
            )
            .get(a.id, at, b.value, at, b.value)
        )
          throw new Problem(409, "Reading conflicts with the meter history");
        const mid = id();
        db.prepare("INSERT INTO meter_readings VALUES (?,?,?,?,?)").run(
          mid,
          a.id,
          c.user.id,
          b.value,
          at,
        );
        audit(c, a.site_id, "meter", mid, "recorded");
        evaluateMeterRules(c, a.id, mid, b.value);
        return { id: mid };
      })();
    }),
  );
}
