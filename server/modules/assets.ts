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
function parentAsset(db: DB, siteId: string, parentId: string | null, assetId?: string) {
  if (!parentId) return;
  const parent = one(db, "SELECT id,parent_asset_id,status FROM assets WHERE id=? AND site_id=?", parentId, siteId);
  if (parent.status === "retired")
    throw new Problem(409, "A retired asset cannot be a parent");
  const seen = new Set<string>(assetId ? [assetId] : []);
  let current: string | null = parent.id;
  while (current) {
    if (seen.has(current))
      throw new Problem(409, "An asset cannot be placed below itself", "ASSET_HIERARCHY_CYCLE");
    seen.add(current);
    current = one(db, "SELECT parent_asset_id FROM assets WHERE id=?", current).parent_asset_id;
  }
}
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
          "SELECT a.*,l.name AS location,p.name AS parent_name,p.tag AS parent_tag FROM assets a JOIN locations l ON l.id=a.location_id LEFT JOIN assets p ON p.id=a.parent_asset_id WHERE a.site_id=? AND (a.name LIKE ? OR a.tag LIKE ?) ORDER BY a.tag LIMIT ? OFFSET ?",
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
        parent: a.parent_asset_id
          ? one(db, "SELECT id,tag,name,status FROM assets WHERE id=?", a.parent_asset_id)
          : null,
        children: rows(
          db,
          "SELECT id,tag,name,status FROM assets WHERE parent_asset_id=? ORDER BY tag,id",
          a.id,
        ),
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
      parentAsset(db, sid, b.parentAssetId);
      const aid = id();
      db.transaction(() => {
        db.prepare(
          "INSERT INTO assets(id,site_id,location_id,tag,name,category,serial,warranty_until,parent_asset_id) VALUES (?,?,?,?,?,?,?,?,?)",
        ).run(
          aid,
          sid,
          b.locationId,
          b.tag,
          b.name,
          b.category,
          b.serial,
          b.warrantyUntil,
          b.parentAssetId,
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
        parentAsset(db, a.site_id, b.parentAssetId, a.id);
        if (b.status === "retired" && a.status !== "retired") {
          const outstanding = one(
            db,
            `SELECT
            (SELECT count(*) FROM work_orders WHERE asset_id=? AND status NOT IN ('completed','cancelled')) AS work,
            (SELECT count(*) FROM maintenance_plans WHERE asset_id=? AND active=1) AS plans,
            (SELECT count(*) FROM incidents WHERE asset_id=? AND status!='resolved') AS incidents,
            (SELECT count(*) FROM assets WHERE parent_asset_id=? AND status!='retired') AS children`,
            a.id,
            a.id,
            a.id,
            a.id,
          );
          if (outstanding.work || outstanding.plans || outstanding.incidents || outstanding.children)
            throw new Problem(
              409,
              "Finish or cancel outstanding work, pause preventive plans, resolve incidents, and retire child assets before retiring this asset.",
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
          "UPDATE assets SET name=?,tag=?,location_id=?,category=?,serial=?,warranty_until=?,parent_asset_id=?,status=?,version=version+1 WHERE id=?",
        ).run(
          b.name,
          b.tag,
          b.locationId,
          b.category,
          b.serial,
          b.warrantyUntil,
          b.parentAssetId,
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
