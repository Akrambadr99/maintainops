import type { Express } from "express";
import type { DB } from "../db/database";
import { z } from "zod";
import { text } from "../../shared/validation";
import {
  endpoint,
  permit,
  site,
  one,
  rows,
  id,
  audit,
  Problem,
  type Context,
} from "../core";
export const timeWindow = z.object({
  startsAt: z.iso.datetime(),
  endsAt: z.iso.datetime(),
});
export function normalizedWindow(
  b: z.infer<typeof timeWindow>,
  maxHours: number,
) {
  const start = new Date(b.startsAt).toISOString(),
    end = new Date(b.endsAt).toISOString();
  if (end <= start || Date.parse(end) - Date.parse(start) > maxHours * 3600000)
    throw new Problem(
      400,
      `Time window must be positive and at most ${maxHours} hours`,
    );
  return { start, end };
}
export function schedulable(c: Context, siteId: string, technicianId: string) {
  one(
    c.db,
    "SELECT u.id FROM users u JOIN user_sites s ON s.user_id=u.id WHERE u.id=? AND s.site_id=? AND u.org_id=? AND u.active=1 AND u.role IN ('admin','manager','technician')",
    technicianId,
    siteId,
    c.user.org_id,
  );
}
export function checkBookingWindow(
  db: DB,
  technicianId: string,
  start: string,
  end: string,
  exclude = "",
) {
  if (
    db
      .prepare(
        "SELECT 1 FROM bookings WHERE technician_id=? AND starts_at<? AND ends_at>? AND id!=?",
      )
      .get(technicianId, end, start, exclude)
  )
    throw new Problem(409, "Technician already has an overlapping booking");
  if (
    db
      .prepare(
        "SELECT 1 FROM technician_unavailability WHERE technician_id=? AND starts_at<? AND ends_at>?",
      )
      .get(technicianId, end, start)
  )
    throw new Problem(409, "Technician is unavailable during this period");
}
export function availability(app: Express, db: DB) {
  app.get(
    "/api/sites/:siteId/unavailability",
    endpoint(db, (c, r) => {
      site(c, String(r.params.siteId));
      return rows(
        db,
        "SELECT a.*,u.name AS technician FROM technician_unavailability a JOIN users u ON u.id=a.technician_id JOIN user_sites s ON s.user_id=u.id WHERE s.site_id=? AND u.org_id=? ORDER BY a.starts_at,a.id",
        r.params.siteId,
        c.user.org_id,
      );
    }),
  );
  app.post(
    "/api/sites/:siteId/unavailability",
    endpoint(db, (c, r) => {
      permit(c, ["admin", "manager"]);
      const sid = String(r.params.siteId);
      site(c, sid);
      const b = timeWindow
          .extend({ technicianId: text, reason: text })
          .parse(r.body),
        { start, end } = normalizedWindow(b, 24 * 366);
      return db.transaction(() => {
        schedulable(c, sid, b.technicianId);
        checkBookingWindow(db, b.technicianId, start, end);
        const aid = id();
        db.prepare(
          "INSERT INTO technician_unavailability VALUES (?,?,?,?,?)",
        ).run(aid, b.technicianId, start, end, b.reason);
        audit(c, sid, "availability", aid, "unavailable", {
          technicianId: b.technicianId,
          startsAt: start,
          endsAt: end,
        });
        return { id: aid };
      })();
    }),
  );
  app.delete(
    "/api/sites/:siteId/unavailability/:id",
    endpoint(db, (c, r) => {
      permit(c, ["admin", "manager"]);
      const sid = String(r.params.siteId);
      site(c, sid);
      return db.transaction(() => {
        const a = one(
          db,
          "SELECT a.* FROM technician_unavailability a JOIN user_sites s ON s.user_id=a.technician_id WHERE a.id=? AND s.site_id=?",
          r.params.id,
          sid,
        );
        db.prepare("DELETE FROM technician_unavailability WHERE id=?").run(
          a.id,
        );
        audit(c, sid, "availability", a.id, "availability_restored", {
          technicianId: a.technician_id,
        });
        return { ok: true };
      })();
    }),
  );
}
