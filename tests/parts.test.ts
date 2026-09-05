import { test, expect } from "vitest";
import { fixture } from "./harness";
test("concurrent reservations cannot oversell and adjustment preserves commitments", async () => {
  const f = await fixture();
  try {
    const c = await f.client();
    const result = await Promise.all(
      ["cairo-w1", "cairo-w2"].map((w) =>
        c(`/work-orders/${w}/reservations`, "POST", {
          partId: "cairo-p1",
          quantity: 2,
        }),
      ),
    );
    expect(result.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(
      (
        await c("/parts/cairo-p1/adjust", "POST", {
          quantity: -2,
          reason: "Cycle count correction",
        })
      ).status,
    ).toBe(409);
    expect(
      (
        await c("/work-orders/cairo-w1/reservations", "POST", {
          partId: "leeds-p1",
          quantity: 1,
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await c("/work-orders/cairo-w1/reservations", "POST", {
          partId: "cairo-p1",
          quantity: -1,
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await c("/parts/cairo-p1/adjust", "POST", {
          quantity: 5,
          reason: "Stock count correction",
        })
      ).status,
    ).toBe(200);
    const balance = f.db
      .prepare("SELECT sum(quantity) AS n FROM stock_movements WHERE part_id=?")
      .get("cairo-p1");
    expect(balance).toEqual({ n: 8 });
  } finally {
    await f.close();
  }
});
test("released reservations cannot be released twice", async () => {
  const f = await fixture();
  try {
    const c = await f.client();
    const r = await c("/work-orders/cairo-w1/reservations", "POST", {
      partId: "cairo-p1",
      quantity: 1,
    });
    expect((await c(`/reservations/${r.data.id}`, "DELETE")).status).toBe(200);
    expect((await c(`/reservations/${r.data.id}`, "DELETE")).status).toBe(409);
  } finally {
    await f.close();
  }
});
