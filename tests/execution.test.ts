import { randomUUID } from "node:crypto";
import { test, expect } from "vitest";
import { fixture } from "./harness";

test("planning revisions labor retries and captured valuation produce auditable period reports", async () => {
  const f = await fixture();
  try {
    const c = await f.client(),
      tech = await f.client("tech");
    const path = "/work-orders/cairo-w1";
    const input = {
      title: "Revised service",
      description: "Check and replace filter",
      priority: "high",
      dueDate: "2026-10-10",
      estimatedHours: 2,
      version: 1,
    };
    expect((await tech(path, "PATCH", input)).status).toBe(403);
    expect((await c(path, "PATCH", input)).status).toBe(200);
    expect((await c(path, "PATCH", input)).data.code).toBe("STALE_VERSION");
    const labor = {
      minutes: 45,
      note: "Inspect and replace filter",
      requestKey: randomUUID(),
    };
    const first = await tech(path + "/labor", "POST", labor),
      retry = await tech(path + "/labor", "POST", labor);
    expect(first.status).toBe(200);
    expect(retry.data.id).toBe(first.data.id);
    expect(
      (await tech(path + "/labor", "POST", { ...labor, minutes: 60 })).status,
    ).toBe(409);
    expect((await c(path)).data.labor).toHaveLength(1);
    await tech(path + "/reservations", "POST", {
      partId: "cairo-p1",
      quantity: 2,
    });
    await tech(path + "/transition", "POST", {
      status: "in_progress",
      version: 2,
    });
    let w = (await c(path)).data;
    for (const item of w.checklist) {
      await tech(path + "/checklist/" + item.id, "PATCH", {
        done: true,
        version: w.version,
      });
      w = (await c(path)).data;
    }
    const unit = (
      f.db.prepare("SELECT unit_cost FROM parts WHERE id='cairo-p1'").get() as {
        unit_cost: number;
      }
    ).unit_cost;
    expect(
      (
        await tech(path + "/transition", "POST", {
          status: "completed",
          version: w.version,
          note: "Verified complete maintenance",
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await tech(path + "/labor", "POST", {
          ...labor,
          requestKey: randomUUID(),
        })
      ).status,
    ).toBe(409);
    expect((await tech(path + "/labor", "POST", labor)).data.id).toBe(
      first.data.id,
    );
    f.db.prepare("UPDATE parts SET unit_cost=99999 WHERE id='cairo-p1'").run();
    f.db
      .prepare("UPDATE work_labor SET created_at=? WHERE id=?")
      .run("2026-10-10 08:00:00", first.data.id);
    f.db
      .prepare("UPDATE stock_movements SET created_at=? WHERE work_order_id=?")
      .run("2026-10-10 08:00:00", "cairo-w1");
    f.db
      .prepare("UPDATE work_orders SET completed_at=? WHERE id=?")
      .run("2026-10-10 08:00:00", "cairo-w1");
    let report = (await c("/sites/cairo/reports?from=2026-10-10&to=2026-10-10"))
      .data;
    expect(report.activity).toEqual({
      completed: 1,
      laborMinutes: 45,
      partsValue: 2 * unit,
      unvaluedMovements: 0,
      recordedDowntimeMinutes: 0,
      downtimeIncidents: 0,
    });
    expect(
      (await c("/sites/cairo/reports?from=2026-10-11")).data.activity
        .laborMinutes,
    ).toBe(0);
    expect(
      (await c("/sites/cairo/reports?from=2026-10-11&to=2026-10-10")).status,
    ).toBe(400);
    expect(
      (
        await c("/labor/" + first.data.id + "/void", "POST", {
          reason: "Entered against wrong job",
        })
      ).status,
    ).toBe(200);
    report = (await c("/sites/cairo/reports?from=2026-10-10&to=2026-10-10"))
      .data;
    expect(report.activity.laborMinutes).toBe(0);
    expect((await c(path)).data.labor[0].void_reason).toBe(
      "Entered against wrong job",
    );
  } finally {
    await f.close();
  }
});
