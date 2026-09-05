import type { Express } from "express";
import type { DB } from "../db/database";
import { z } from "zod";
import { text, revision } from "../../shared/validation";
import {
  endpoint,
  permit,
  site,
  one,
  rows,
  id,
  audit,
  version,
  type Context,
} from "../core";
import { createOrder } from "./work-orders";
export function evaluateMeterRules(
  c: Context,
  assetId: string,
  readingId: string,
  value: number,
) {
  for (const rule of rows(
    c.db,
    "SELECT * FROM meter_rules WHERE asset_id=? AND active=1 AND work_order_id IS NULL AND threshold<=? ORDER BY id",
    assetId,
    value,
  )) {
    const due = new Date();
    due.setUTCDate(due.getUTCDate() + rule.lead_days);
    const wid = createOrder(c, rule.site_id, {
      assetId,
      title: rule.title,
      description: `Operating-hour threshold ${rule.threshold} reached by reading ${value}.`,
      priority: "normal",
      dueDate: due.toISOString().slice(0, 10),
      estimatedHours: 1,
    });
    c.db
      .prepare(
        "UPDATE meter_rules SET work_order_id=?,reading_id=?,version=version+1 WHERE id=?",
      )
      .run(wid, readingId, rule.id);
    audit(c, rule.site_id, "meter_rule", rule.id, "follow_up_created", {
      workOrderId: wid,
      readingId,
    });
  }
}
export function meterRules(app: Express, db: DB) {
  app.get(
    "/api/sites/:siteId/meter-rules",
    endpoint(db, (c, r) => {
      site(c, String(r.params.siteId));
      return rows(
        db,
        "SELECT m.*,a.name AS asset,w.status AS work_status FROM meter_rules m JOIN assets a ON a.id=m.asset_id LEFT JOIN work_orders w ON w.id=m.work_order_id WHERE m.site_id=? ORDER BY a.name,m.threshold,m.id",
        r.params.siteId,
      );
    }),
  );
  app.post(
    "/api/sites/:siteId/meter-rules",
    endpoint(db, (c, r) => {
      permit(c, ["admin", "manager"]);
      const sid = String(r.params.siteId);
      site(c, sid);
      const b = z
        .object({
          assetId: text,
          title: text,
          threshold: z.number().finite().min(0).max(1e12),
          leadDays: z.number().int().min(0).max(365),
        })
        .parse(r.body);
      return db.transaction(() => {
        one(
          db,
          "SELECT id FROM assets WHERE id=? AND site_id=? AND status!='retired'",
          b.assetId,
          sid,
        );
        const rid = id();
        db.prepare(
          "INSERT INTO meter_rules(id,site_id,asset_id,title,threshold,lead_days) VALUES (?,?,?,?,?,?)",
        ).run(rid, sid, b.assetId, b.title, b.threshold, b.leadDays);
        audit(c, sid, "meter_rule", rid, "configured");
        return { id: rid };
      })();
    }),
  );
  app.patch(
    "/api/meter-rules/:id",
    endpoint(db, (c, r) => {
      permit(c, ["admin", "manager"]);
      const b = z
        .object({ active: z.boolean(), version: revision })
        .parse(r.body);
      return db.transaction(() => {
        const rule = one(
          db,
          "SELECT * FROM meter_rules WHERE id=?",
          r.params.id,
        );
        site(c, rule.site_id);
        version(rule, b.version);
        db.prepare(
          "UPDATE meter_rules SET active=?,version=version+1 WHERE id=?",
        ).run(Number(b.active), rule.id);
        audit(
          c,
          rule.site_id,
          "meter_rule",
          rule.id,
          b.active ? "enabled" : "disabled",
        );
        return { ok: true };
      })();
    }),
  );
}
