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
    expect((await c("/sites/cairo/schedule")).data).toHaveLength(2);
  } finally {
    await f.close();
  }
});

test("unavailability rescheduling and cancellation preserve cross-site capacity and revision integrity", async () => {
  const f = await fixture();
  try {
    const c = await f.client();
    const away = {
      technicianId: "tech",
      startsAt: "2026-10-01T08:00:00Z",
      endsAt: "2026-10-01T12:00:00Z",
      reason: "Training",
    };
    const absence = await c("/sites/cairo/unavailability", "POST", away);
    expect(absence.status).toBe(200);
    expect(
      (await c("/work-orders/cairo-w1/bookings", "POST", away)).status,
    ).toBe(409);
    const made = await c("/work-orders/cairo-w1/bookings", "POST", {
      startsAt: away.endsAt,
      endsAt: "2026-10-01T13:00:00Z",
    });
    expect(made.status).toBe(200);
    const path = "/bookings/" + made.data.id;
    expect(
      (
        await c("/sites/cairo/unavailability", "POST", {
          ...away,
          startsAt: away.endsAt,
          endsAt: "2026-10-01T14:00:00Z",
        })
      ).status,
    ).toBe(409);
    expect((await c(path, "PATCH", { ...away, version: 1 })).status).toBe(409);
    expect(
      (await c("/work-orders/cairo-w1")).data.bookings.find(
        (b: any) => b.id === made.data.id,
      ).version,
    ).toBe(1);
    const next = {
      startsAt: "2026-10-01T14:00:00Z",
      endsAt: "2026-10-01T15:00:00Z",
      version: 1,
    };
    expect((await c(path, "PATCH", next)).status).toBe(200);
    expect((await c(path, "PATCH", next)).data.code).toBe("STALE_VERSION");
    expect((await c(path, "DELETE", { version: 1 })).status).toBe(409);
    expect(
      (await c("/work-orders/cairo-w1")).data.bookings.find(
        (b: any) => b.id === made.data.id,
      ).starts_at,
    ).toBe("2026-10-01T14:00:00.000Z");
    expect((await c(path, "DELETE", { version: 2 })).status).toBe(200);
    expect((await c("/work-orders/cairo-w1")).data.bookings).toHaveLength(0);
    expect(
      (await c("/sites/cairo/unavailability/" + absence.data.id, "DELETE"))
        .status,
    ).toBe(200);
    expect(
      (await c("/work-orders/cairo-w1/bookings", "POST", away)).status,
    ).toBe(200);
    f.db
      .prepare("DELETE FROM user_sites WHERE user_id=? AND site_id=?")
      .run("tech", "cairo");
    expect(
      (await c("/work-orders/cairo-w1/bookings", "POST", next)).status,
    ).toBe(404);
    const viewer = await f.client("viewer");
    expect(
      (await viewer("/sites/cairo/unavailability", "POST", away)).status,
    ).toBe(403);
    expect((await c("/sites/leeds/unavailability", "POST", away)).status).toBe(
      404,
    );
  } finally {
    await f.close();
  }
});
