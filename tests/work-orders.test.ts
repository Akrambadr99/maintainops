import { test, expect } from "vitest";
import { fixture } from "./harness";
test("completion requires checklist and atomically consumes reservations once", async () => {
  const f = await fixture();
  try {
    const c = await f.client("tech"),
      wid = "cairo-w1";
    expect(
      (
        await c(`/work-orders/${wid}/reservations`, "POST", {
          partId: "cairo-p1",
          quantity: 2,
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await c(`/work-orders/${wid}/transition`, "POST", {
          status: "in_progress",
          version: 1,
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await c(`/work-orders/${wid}/transition`, "POST", {
          status: "completed",
          version: 2,
          note: "Filter replaced and tested",
        })
      ).status,
    ).toBe(409);
    expect(
      f.db.prepare("SELECT on_hand FROM parts WHERE id=?").get("cairo-p1"),
    ).toEqual({ on_hand: 3 });
    let w = (await c(`/work-orders/${wid}`)).data;
    for (const item of w.checklist) {
      expect(
        (
          await c(`/work-orders/${wid}/checklist/${item.id}`, "PATCH", {
            done: true,
            version: w.version,
          })
        ).status,
      ).toBe(200);
      w = (await c(`/work-orders/${wid}`)).data;
    }
    expect(
      (
        await c(`/work-orders/${wid}/transition`, "POST", {
          status: "completed",
          version: w.version,
          note: "Filter replaced and tested",
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await c(`/work-orders/${wid}/transition`, "POST", {
          status: "completed",
          version: w.version,
          note: "Duplicate request",
        })
      ).status,
    ).toBe(409);
    expect(
      f.db.prepare("SELECT on_hand FROM parts WHERE id=?").get("cairo-p1"),
    ).toEqual({ on_hand: 1 });
    expect(
      f.db
        .prepare(
          "SELECT count(*) AS n FROM asset_history WHERE work_order_id=?",
        )
        .get(wid),
    ).toEqual({ n: 1 });
    expect(
      f.db
        .prepare(
          "SELECT count(*) AS n FROM reservations WHERE status='consumed' AND work_order_id='cairo-w1'",
        )
        .get(),
    ).toEqual({ n: 1 });
    expect(
      (
        await c(`/work-orders/${wid}/checklist/${w.checklist[0].id}`, "PATCH", {
          done: false,
          version: w.version + 1,
        })
      ).status,
    ).toBe(409);
  } finally {
    await f.close();
  }
});
test("stale revisions and unassigned technicians cannot overwrite work", async () => {
  const f = await fixture();
  try {
    const c = await f.client(),
      other = await f.client("tech2");
    expect(
      (
        await other("/work-orders/cairo-w1/transition", "POST", {
          status: "in_progress",
          version: 1,
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await c("/work-orders/cairo-w1/assignment", "POST", {
          assigneeId: "tech2",
          version: 1,
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await c("/work-orders/cairo-w1/transition", "POST", {
          status: "in_progress",
          version: 1,
        })
      ).status,
    ).toBe(409);
    expect(
      (
        await c("/work-orders/cairo-w1/assignment", "POST", {
          assigneeId: "outsider",
          version: 2,
        })
      ).status,
    ).toBe(404);
    expect((await other("/notifications")).data).toHaveLength(1);
  } finally {
    await f.close();
  }
});
test("cancellation releases reserved stock and leaves asset history unchanged", async () => {
  const f = await fixture();
  try {
    const c = await f.client();
    await c("/work-orders/cairo-w1/reservations", "POST", {
      partId: "cairo-p1",
      quantity: 3,
    });
    expect(
      (
        await c("/work-orders/cairo-w1/transition", "POST", {
          status: "cancelled",
          version: 1,
        })
      ).status,
    ).toBe(200);
    expect(
      (await c("/sites/cairo/parts")).data.find((p: any) => p.id === "cairo-p1")
        .available,
    ).toBe(3);
    expect(
      f.db
        .prepare(
          "SELECT count(*) AS n FROM asset_history WHERE work_order_id='cairo-w1'",
        )
        .get(),
    ).toEqual({ n: 0 });
  } finally {
    await f.close();
  }
});
