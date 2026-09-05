import { test, expect } from "vitest";
import { fixture } from "./harness";
test("recurrence generation is replay-safe and pause is enforced", async () => {
  const f = await fixture();
  try {
    const c = await f.client();
    expect(
      (await c("/plans/cairo-pm/generate", "POST", { through: "2026-11-01" }))
        .data.generated,
    ).toBe(3);
    expect(
      (await c("/plans/cairo-pm/generate", "POST", { through: "2026-11-01" }))
        .data.generated,
    ).toBe(0);
    expect(
      f.db
        .prepare("SELECT count(*) AS n FROM plan_occurrences WHERE plan_id=?")
        .get("cairo-pm"),
    ).toEqual({ n: 3 });
    await c("/plans/cairo-pm", "PATCH", { active: false });
    expect(
      (await c("/plans/cairo-pm/generate", "POST", { through: "2026-12-01" }))
        .status,
    ).toBe(409);
    expect(
      (
        await c("/sites/cairo/plans", "POST", {
          assetId: "cairo-a1",
          title: "Daily",
          intervalDays: 0,
          nextDue: "2026-09-01",
        })
      ).status,
    ).toBe(400);
  } finally {
    await f.close();
  }
});
test("overlapping bookings reject while adjacent bookings succeed", async () => {
  const f = await fixture();
  try {
    const c = await f.client();
    const b = {
      startsAt: "2026-09-10T08:00:00.000Z",
      endsAt: "2026-09-10T10:00:00.000Z",
    };
    expect((await c("/work-orders/cairo-w1/bookings", "POST", b)).status).toBe(
      200,
    );
    expect((await c("/work-orders/cairo-w2/bookings", "POST", b)).status).toBe(
      409,
    );
    expect(
      (
        await c("/work-orders/cairo-w2/bookings", "POST", {
          startsAt: b.endsAt,
          endsAt: "2026-09-10T11:00:00.000Z",
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await c("/work-orders/cairo-w1/assignment", "POST", {
          assigneeId: "tech2",
          version: 1,
        })
      ).status,
    ).toBe(409);
    await c("/work-orders/cairo-w1/transition", "POST", {
      status: "cancelled",
      version: 1,
    });
    expect((await c("/sites/cairo/schedule")).data).toHaveLength(1);
  } finally {
    await f.close();
  }
});
