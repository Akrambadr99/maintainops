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
  type Context,
  type Row,
} from "../core";
import { createOrder } from "./work-orders";
const common = z.object({
  notes: z.string().trim().min(5).max(5000),
  dueDate: date,
  requestKey: z.uuid().optional(),
});
function priorInspection(
  c: Context,
  a: Row,
  key: string | undefined,
  submission: string,
) {
  if (!key) return null;
  const prior = c.db
    .prepare(
      "SELECT * FROM inspections WHERE asset_id=? AND actor_id=? AND request_key=?",
    )
    .get(a.id, c.user.id, key) as Row | undefined;
  if (prior && prior.submission !== submission)
    throw new Problem(
      409,
      "Submission key already used for another inspection",
    );
  return prior ? { id: prior.id, workOrderId: prior.work_order_id } : null;
}
function persist(
  c: Context,
  a: Row,
  b: z.infer<typeof common>,
  result: string,
  snapshot: object | null,
  submission: string,
) {
  if (a.status === "retired")
    throw new Problem(409, "Retired assets cannot receive new inspections");
  const iid = id(),
    wid =
      result === "fail"
        ? createOrder(c, a.site_id, {
            assetId: a.id,
            title: `Correct failed inspection: ${a.name}`,
            description: b.notes,
            priority: "high",
            dueDate: b.dueDate,
            estimatedHours: 1,
          })
        : null;
  c.db
    .prepare(
      "INSERT INTO inspections(id,asset_id,actor_id,result,notes,work_order_id,procedure_snapshot,request_key,submission) VALUES (?,?,?,?,?,?,?,?,?)",
    )
    .run(
      iid,
      a.id,
      c.user.id,
      result,
      b.notes,
      wid,
      snapshot ? JSON.stringify(snapshot) : null,
      b.requestKey || null,
      submission,
    );
  audit(c, a.site_id, "inspection", iid, result, {
    assetId: a.id,
    workOrderId: wid,
  });
  return { id: iid, workOrderId: wid };
}
export function inspections(app: Express, db: DB) {
  app.get(
    "/api/sites/:siteId/inspections",
    endpoint(db, (c, r) => {
      site(c, String(r.params.siteId));
      return rows(
        db,
        "SELECT i.*,a.name AS asset,u.name AS actor,w.status AS work_status FROM inspections i JOIN assets a ON a.id=i.asset_id JOIN users u ON u.id=i.actor_id LEFT JOIN work_orders w ON w.id=i.work_order_id WHERE a.site_id=? ORDER BY i.created_at DESC,i.id",
        r.params.siteId,
      ).map((i) => ({
        ...i,
        procedure_snapshot: i.procedure_snapshot
          ? JSON.parse(i.procedure_snapshot)
          : null,
        submission: undefined,
        request_key: undefined,
      }));
    }),
  );
  app.post(
    "/api/assets/:id/inspections",
    endpoint(db, (c, r) => {
      permit(c, ["admin", "manager", "technician"]);
      const b = common
        .extend({ result: z.enum(["pass", "fail"]) })
        .parse(r.body);
      return db.transaction(() => {
        const a = one(db, "SELECT * FROM assets WHERE id=?", r.params.id);
        site(c, a.site_id);
        const submission = JSON.stringify(b),
          prior = priorInspection(c, a, b.requestKey, submission);
        return prior || persist(c, a, b, b.result, null, submission);
      })();
    }),
  );
  app.post(
    "/api/assets/:id/procedure-inspections",
    endpoint(db, (c, r) => {
      permit(c, ["admin", "manager", "technician"]);
      const b = common
        .extend({
          requestKey: z.uuid(),
          procedureId: text,
          procedureVersion: revision,
          checks: z
            .array(
              z.object({
                passed: z.boolean(),
                note: z.string().trim().max(1000),
              }),
            )
            .min(1)
            .max(100),
        })
        .parse(r.body);
      return db.transaction(() => {
        const a = one(db, "SELECT * FROM assets WHERE id=?", r.params.id);
        site(c, a.site_id);
        const submission = JSON.stringify(b),
          prior = priorInspection(c, a, b.requestKey, submission);
        if (prior) return prior;
        const p = one(
          db,
          "SELECT * FROM procedures WHERE id=? AND site_id=?",
          b.procedureId,
          a.site_id,
        );
        version(p, b.procedureVersion);
        const steps = JSON.parse(p.steps) as string[];
        if (steps.length !== b.checks.length)
          throw new Problem(400, "Every procedure step requires a finding");
        if (b.checks.some((c) => !c.passed && c.note.length < 5))
          throw new Problem(
            400,
            "Describe each failed finding in at least five characters",
          );
        const snapshot = {
          id: p.id,
          title: p.title,
          version: p.version,
          checks: steps.map((label, i) => ({ label, ...b.checks[i] })),
        };
        const result = b.checks.every((c) => c.passed) ? "pass" : "fail";
        return persist(c, a, b, result, snapshot, submission);
      })();
    }),
  );
}
