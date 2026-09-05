import type { Express } from "express";
import type { DB } from "../db/database";
import { z } from "zod";
import { assetInput, pageQuery, revision } from "../../shared/validation";
import {
  endpoint,
  site,
  permit,
  rows,
  one,
  id,
  audit,
  version,
  Problem,
} from "../core";
export function assets(app: Express, db: DB) {
  app.get(
    "/api/sites/:siteId/locations",
    endpoint(db, (c, r) => {
      site(c, String(r.params.siteId));
      return rows(
        db,
        "SELECT * FROM locations WHERE site_id=? ORDER BY name",
        r.params.siteId,
      );
    }),
  );
  app.get(
    "/api/sites/:siteId/assets",
    endpoint(db, (c, r) => {
      site(c, String(r.params.siteId));
      const q = pageQuery(r.query);
      const args = [r.params.siteId, `%${q.q}%`, `%${q.q}%`];
      return {
        items: rows(
          db,
          "SELECT a.*,l.name AS location FROM assets a JOIN locations l ON l.id=a.location_id WHERE a.site_id=? AND (a.name LIKE ? OR a.tag LIKE ?) ORDER BY a.tag LIMIT ? OFFSET ?",
          ...args,
          q.limit,
          (q.page - 1) * q.limit,
        ),
        total: one(
          db,
          "SELECT count(*) AS n FROM assets WHERE site_id=? AND (name LIKE ? OR tag LIKE ?)",
          ...args,
        ).n,
      };
    }),
  );
  app.get(
    "/api/assets/:id",
    endpoint(db, (c, r) => {
      const a = one(db, "SELECT * FROM assets WHERE id=?", r.params.id);
      site(c, a.site_id);
      return {
        ...a,
        workOrders: rows(
          db,
          "SELECT id,title,status,assignee_id,due_date FROM work_orders WHERE asset_id=? ORDER BY due_date,id",
          a.id,
        ),
        incidents: rows(
          db,
          "SELECT id,title,status,work_order_id,resolution FROM incidents WHERE asset_id=? ORDER BY created_at DESC,id",
          a.id,
        ),
        history: rows(
          db,
          "SELECT * FROM asset_history WHERE asset_id=? ORDER BY created_at DESC,id DESC",
          a.id,
        ),
      };
    }),
  );
  app.post(
    "/api/sites/:siteId/assets",
    endpoint(db, (c, r) => {
      permit(c, ["admin", "manager"]);
      const sid = String(r.params.siteId);
      site(c, sid);
      const b = assetInput.parse(r.body);
      one(
        db,
        "SELECT id FROM locations WHERE id=? AND site_id=?",
        b.locationId,
        sid,
      );
      const aid = id();
      db.transaction(() => {
        db.prepare(
          "INSERT INTO assets(id,site_id,location_id,tag,name,category,serial,warranty_until) VALUES (?,?,?,?,?,?,?,?)",
        ).run(
          aid,
          sid,
          b.locationId,
          b.tag,
          b.name,
          b.category,
          b.serial,
          b.warrantyUntil,
        );
        audit(c, sid, "asset", aid, "created");
      })();
      return { id: aid };
    }),
  );
  app.patch(
    "/api/assets/:id",
    endpoint(db, (c, r) => {
      permit(c, ["admin", "manager"]);
      const b = assetInput
        .extend({
          version: revision,
          status: z.enum(["operational", "maintenance", "retired"]),
        })
        .parse(r.body);
      return db.transaction(() => {
        const a = one(db, "SELECT * FROM assets WHERE id=?", r.params.id);
        site(c, a.site_id);
        version(a, b.version);
        if (b.status === "retired" && a.status !== "retired") {
          const outstanding = one(
            db,
            `SELECT
            (SELECT count(*) FROM work_orders WHERE asset_id=? AND status NOT IN ('completed','cancelled')) AS work,
            (SELECT count(*) FROM maintenance_plans WHERE asset_id=? AND active=1) AS plans,
            (SELECT count(*) FROM incidents WHERE asset_id=? AND status!='resolved') AS incidents`,
            a.id,
            a.id,
            a.id,
          );
          if (outstanding.work || outstanding.plans || outstanding.incidents)
            throw new Problem(
              409,
              "Finish or cancel outstanding work, pause preventive plans, and resolve incidents before retiring this asset.",
              "ASSET_HAS_OBLIGATIONS",
              outstanding,
            );
        }
        one(
          db,
          "SELECT id FROM locations WHERE id=? AND site_id=?",
          b.locationId,
          a.site_id,
        );
        db.prepare(
          "UPDATE assets SET name=?,tag=?,location_id=?,category=?,serial=?,warranty_until=?,status=?,version=version+1 WHERE id=?",
        ).run(
          b.name,
          b.tag,
          b.locationId,
          b.category,
          b.serial,
          b.warrantyUntil,
          b.status,
          a.id,
        );
        audit(c, a.site_id, "asset", a.id, "updated");
        if (a.status !== b.status)
          db.prepare(
            "INSERT INTO asset_history(id,asset_id,summary) VALUES (?,?,?)",
          ).run(
            id(),
            a.id,
            `Asset status changed from ${a.status} to ${b.status}`,
          );
        return { ok: true, version: a.version + 1 };
      })();
    }),
  );
}
