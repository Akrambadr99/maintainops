import type { Express } from "express";
import type { DB } from "../db/database";
import { endpoint, site, rows, one } from "../core";
import { z } from "zod";
import { date } from "../../shared/validation";
export function reports(app: Express, db: DB) {
  app.get(
    "/api/sites/:siteId/reports",
    endpoint(db, (c, r) => {
      const operatingSite = site(c, String(r.params.siteId));
      const sid = r.params.siteId;
      const q = z
        .object({ from: date.optional(), to: date.optional() })
        .refine(
          (q) => !q.from || !q.to || q.from <= q.to,
          "Start date must not follow end date",
        )
        .parse(r.query);
      const from = q.from || "",
        to = q.to || "";
      const dayParts = new Intl.DateTimeFormat("en", {
        timeZone: operatingSite.timezone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).formatToParts(new Date());
      const day = (type: string) =>
        dayParts.find((p) => p.type === type)!.value;
      const today = `${day("year")}-${day("month")}-${day("day")}`;
      return {
        period: {
          from,
          to,
          activityTimezone: "UTC",
          snapshotDate: today,
          siteTimezone: operatingSite.timezone,
        },
        activity: {
          completed: one(
            db,
            "SELECT count(*) AS n FROM work_orders WHERE site_id=? AND status='completed' AND (?='' OR date(completed_at)>=?) AND (?='' OR date(completed_at)<=?)",
            sid,
            from,
            from,
            to,
            to,
          ).n,
          laborMinutes: one(
            db,
            "SELECT COALESCE(sum(l.minutes),0) AS n FROM work_labor l JOIN work_orders w ON w.id=l.work_order_id WHERE w.site_id=? AND l.voided_at IS NULL AND (?='' OR date(l.created_at)>=?) AND (?='' OR date(l.created_at)<=?)",
            sid,
            from,
            from,
            to,
            to,
          ).n,
          partsValue: one(
            db,
            "SELECT COALESCE(sum(-m.quantity*m.unit_cost),0) AS n FROM stock_movements m JOIN parts p ON p.id=m.part_id WHERE p.site_id=? AND m.work_order_id IS NOT NULL AND m.quantity<0 AND m.unit_cost IS NOT NULL AND (?='' OR date(m.created_at)>=?) AND (?='' OR date(m.created_at)<=?)",
            sid,
            from,
            from,
            to,
            to,
          ).n,
          unvaluedMovements: one(
            db,
            "SELECT count(*) AS n FROM stock_movements m JOIN parts p ON p.id=m.part_id WHERE p.site_id=? AND m.work_order_id IS NOT NULL AND m.quantity<0 AND m.unit_cost IS NULL AND (?='' OR date(m.created_at)>=?) AND (?='' OR date(m.created_at)<=?)",
            sid,
            from,
            from,
            to,
            to,
          ).n,
          recordedDowntimeMinutes: one(
            db,
            "SELECT COALESCE(round(sum((julianday(CASE WHEN ?='' OR downtime_ended_at<datetime(?,'+1 day') THEN downtime_ended_at ELSE datetime(?,'+1 day') END)-julianday(CASE WHEN ?='' OR downtime_started_at>=? THEN downtime_started_at ELSE datetime(?) END))*1440)),0) AS n FROM incidents WHERE site_id=? AND downtime_started_at IS NOT NULL AND downtime_ended_at IS NOT NULL AND (?='' OR downtime_ended_at>=?) AND (?='' OR downtime_started_at<datetime(?,'+1 day'))",
            to,
            to,
            to,
            from,
            from,
            from,
            sid,
            from,
            from,
            to,
            to,
          ).n,
          downtimeIncidents: one(
            db,
            "SELECT count(*) AS n FROM incidents WHERE site_id=? AND downtime_started_at IS NOT NULL AND downtime_ended_at IS NOT NULL AND (?='' OR downtime_ended_at>=?) AND (?='' OR downtime_started_at<datetime(?,'+1 day'))",
            sid,
            from,
            from,
            to,
            to,
          ).n,
        },
        work: rows(
          db,
          "SELECT status,count(*) AS count FROM work_orders WHERE site_id=? GROUP BY status",
          sid,
        ),
        overdue: one(
          db,
          "SELECT count(*) AS count FROM work_orders WHERE site_id=? AND status NOT IN ('completed','cancelled') AND due_date<?",
          sid,
          today,
        ).count,
        lowStock: rows(
          db,
          "SELECT p.*,on_hand-COALESCE((SELECT sum(quantity) FROM reservations WHERE part_id=p.id AND status='reserved'),0) AS available FROM parts p WHERE site_id=? AND available<=reorder_point ORDER BY available,sku",
          sid,
        ),
        workload: rows(
          db,
          "SELECT u.id,u.name,count(w.id) AS orders,COALESCE(sum(w.estimated_hours),0) AS hours FROM users u JOIN user_sites s ON s.user_id=u.id LEFT JOIN work_orders w ON w.assignee_id=u.id AND w.site_id=s.site_id AND w.status NOT IN ('completed','cancelled') WHERE s.site_id=? GROUP BY u.id ORDER BY hours DESC,u.name,u.id",
          sid,
        ),
        consumption: rows(
          db,
          "SELECT p.id,p.name,-sum(m.quantity) AS consumed FROM stock_movements m JOIN parts p ON p.id=m.part_id WHERE p.site_id=? AND m.work_order_id IS NOT NULL AND (?='' OR date(m.created_at)>=?) AND (?='' OR date(m.created_at)<=?) GROUP BY p.id ORDER BY consumed DESC,p.id",
          sid,
          from,
          from,
          to,
          to,
        ),
      };
    }),
  );
}
