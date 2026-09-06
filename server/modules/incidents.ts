import type { Express } from "express";
import type { DB } from "../db/database";
import { z } from "zod";
import { date, text, revision } from "../../shared/validation";
import {
  endpoint,
  permit,
  site,
  one,
  rows,
  id,
  audit,
  Problem,
  version,
} from "../core";
import { createOrder } from "./work-orders";
export function incidents(app: Express, db: DB) {
  app.get(
    "/api/sites/:siteId/incidents",
    endpoint(db, (c, r) => {
      site(c, String(r.params.siteId));
      return rows(
        db,
        "SELECT i.*,a.name AS asset,w.status AS work_status,u.name AS owner,reporter.name AS reporter,resolver.name AS resolver FROM incidents i JOIN assets a ON a.id=i.asset_id LEFT JOIN work_orders w ON w.id=i.work_order_id LEFT JOIN users u ON u.id=w.assignee_id JOIN users reporter ON reporter.id=i.reported_by LEFT JOIN users resolver ON resolver.id=i.resolved_by WHERE i.site_id=? ORDER BY i.created_at DESC,i.id",
        r.params.siteId,
      ).map((i) => ({
        ...i,
        workHistory: rows(
          db,
          "SELECT w.id,w.title,w.status,u.name AS assignee FROM incident_work_orders iw JOIN work_orders w ON w.id=iw.work_order_id LEFT JOIN users u ON u.id=w.assignee_id WHERE iw.incident_id=? ORDER BY w.created_at,w.id",
          i.id,
        ),
      }));
    }),
  );
  app.post(
    "/api/assets/:id/incidents",
    endpoint(db, (c, r) => {
      permit(c, ["admin", "manager", "technician"]);
      const b = z
        .object({
          title: text,
          severity: z.enum(["minor", "major", "critical"]),
          dueDate: date,
          downtimeStartedAt: z.iso.datetime().optional(),
        })
        .parse(r.body);
      return db.transaction(() => {
        const a = one(db, "SELECT * FROM assets WHERE id=?", r.params.id);
        site(c, a.site_id);
        const iid = id();
        const wid = createOrder(c, a.site_id, {
          assetId: a.id,
          title: b.title,
          description: "Incident corrective work",
          priority: b.severity === "critical" ? "critical" : "high",
          dueDate: b.dueDate,
          estimatedHours: 1,
        });
        const downtimeStartedAt = b.downtimeStartedAt
          ? new Date(b.downtimeStartedAt).toISOString()
          : null;
        if (downtimeStartedAt && Date.parse(downtimeStartedAt) > Date.now())
          throw new Problem(400, "Downtime cannot start in the future");
        db.prepare(
          "INSERT INTO incidents(id,site_id,asset_id,reported_by,title,severity,work_order_id,downtime_started_at) VALUES (?,?,?,?,?,?,?,?)",
        ).run(
          iid,
          a.site_id,
          a.id,
          c.user.id,
          b.title,
          b.severity,
          wid,
          downtimeStartedAt,
        );
        db.prepare("INSERT INTO incident_work_orders VALUES (?,?)").run(
          iid,
          wid,
        );
        audit(c, a.site_id, "incident", iid, "reported", {
          downtimeStartedAt,
        });
        return { id: iid, workOrderId: wid };
      })();
    }),
  );
  app.patch(
    "/api/incidents/:id",
    endpoint(db, (c, r) => {
      permit(c, ["admin", "manager"]);
      const b = z
        .object({
          investigation: z.string().trim().min(5).max(5000),
          version: revision,
        })
        .parse(r.body);
      return db.transaction(() => {
        const i = one(db, "SELECT * FROM incidents WHERE id=?", r.params.id);
        site(c, i.site_id);
        version(i, b.version);
        if (i.status !== "open")
          throw new Problem(
            409,
            "Resolved incidents retain their investigation record",
          );
        db.prepare(
          "UPDATE incidents SET investigation=?,version=version+1 WHERE id=?",
        ).run(b.investigation, i.id);
        audit(c, i.site_id, "incident", i.id, "investigation_updated");
        return { ok: true };
      })();
    }),
  );
  app.post(
    "/api/incidents/:id/corrective-work",
    endpoint(db, (c, r) => {
      permit(c, ["admin", "manager"]);
      const b = z.object({ dueDate: date, version: revision }).parse(r.body);
      return db.transaction(() => {
        const i = one(db, "SELECT * FROM incidents WHERE id=?", r.params.id);
        site(c, i.site_id);
        version(i, b.version);
        if (
          i.status !== "open" ||
          !i.work_order_id ||
          one(db, "SELECT status FROM work_orders WHERE id=?", i.work_order_id)
            .status !== "cancelled"
        )
          throw new Problem(
            409,
            "Replacement work is only available for an open incident with cancelled corrective work",
          );
        const wid = createOrder(c, i.site_id, {
          assetId: i.asset_id,
          title: i.title,
          description:
            i.investigation || "Replacement incident corrective work",
          priority: i.severity === "critical" ? "critical" : "high",
          dueDate: b.dueDate,
          estimatedHours: 1,
        });
        db.prepare("INSERT INTO incident_work_orders VALUES (?,?)").run(
          i.id,
          wid,
        );
        db.prepare(
          "UPDATE incidents SET work_order_id=?,version=version+1 WHERE id=?",
        ).run(wid, i.id);
        audit(c, i.site_id, "incident", i.id, "corrective_work_replaced", {
          previous: i.work_order_id,
          workOrderId: wid,
        });
        return { workOrderId: wid };
      })();
    }),
  );
  app.post(
    "/api/incidents/:id/resolve",
    endpoint(db, (c, r) => {
      permit(c, ["admin", "manager"]);
      const b = z
        .object({
          resolution: z.string().trim().min(5).max(5000),
          downtimeEndedAt: z.iso.datetime().optional(),
          version: revision.optional(),
        })
        .parse(r.body);
      return db.transaction(() => {
        const i = one(db, "SELECT * FROM incidents WHERE id=?", r.params.id);
        site(c, i.site_id);
        if (b.version !== undefined) version(i, b.version);
        if (i.status === "resolved")
          throw new Problem(409, "Incident already resolved");
        if (
          i.work_order_id &&
          one(db, "SELECT status FROM work_orders WHERE id=?", i.work_order_id)
            .status !== "completed"
        )
          throw new Problem(
            409,
            "Complete corrective work before resolving this incident",
          );
        const downtimeEndedAt = b.downtimeEndedAt
          ? new Date(b.downtimeEndedAt).toISOString()
          : null;
        if (i.downtime_started_at && !downtimeEndedAt)
          throw new Problem(400, "Record when downtime ended before resolving");
        if (
          downtimeEndedAt &&
          (!i.downtime_started_at ||
            downtimeEndedAt < i.downtime_started_at ||
            Date.parse(downtimeEndedAt) > Date.now())
        )
          throw new Problem(
            400,
            "Downtime must end after it started and cannot end in the future",
          );
        db.prepare(
          "UPDATE incidents SET status='resolved',resolution=?,resolved_at=CURRENT_TIMESTAMP,resolved_by=?,downtime_ended_at=?,version=version+1 WHERE id=?",
        ).run(b.resolution, c.user.id, downtimeEndedAt, i.id);
        audit(c, i.site_id, "incident", i.id, "resolved", {
          downtimeEndedAt,
        });
        return { ok: true };
      })();
    }),
  );
}
