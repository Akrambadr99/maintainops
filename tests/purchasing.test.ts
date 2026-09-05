import { test, expect } from "vitest";
import { fixture } from "./harness";
test("request submit independent approval partial receipt and final receipt are consistent", async () => {
  const f = await fixture();
  try {
    const manager = await f.client("manager"),
      admin = await f.client();
    const made = await manager("/sites/cairo/purchases", "POST", {
      supplierId: "supplier1",
      lines: [{ partId: "cairo-p1", quantity: 5, unitCost: 1500 }],
    });
    expect(made.status).toBe(200);
    const pid = made.data.id;
    expect(
      (
        await manager(`/purchases/${pid}/decision`, "POST", {
          decision: "submitted",
          version: 1,
          note: "Stock replenishment",
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await manager(`/purchases/${pid}/decision`, "POST", {
          decision: "approved",
          version: 2,
          note: "Self review",
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await admin(`/purchases/${pid}/decision`, "POST", {
          decision: "approved",
          version: 2,
          note: "Budget confirmed",
        })
      ).status,
    ).toBe(200);
    const line = (await admin("/sites/cairo/purchases")).data[0].lines[0];
    expect(
      (
        await admin(`/purchases/${pid}/receive`, "POST", {
          lineId: line.id,
          quantity: 6,
          version: 3,
        })
      ).status,
    ).toBe(409);
    expect(
      (
        await admin(`/purchases/${pid}/receive`, "POST", {
          lineId: line.id,
          quantity: 2,
          version: 3,
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await admin(`/purchases/${pid}/receive`, "POST", {
          lineId: line.id,
          quantity: 2,
          version: 3,
        })
      ).status,
    ).toBe(409);
    expect(
      (
        await admin(`/purchases/${pid}/receive`, "POST", {
          lineId: line.id,
          quantity: 3,
          version: 4,
        })
      ).status,
    ).toBe(200);
    expect((await admin("/sites/cairo/purchases")).data[0].status).toBe(
      "received",
    );
    expect(
      f.db.prepare("SELECT on_hand FROM parts WHERE id=?").get("cairo-p1"),
    ).toEqual({ on_hand: 8 });
    expect(f.db.prepare("SELECT count(*) AS n FROM receipts").get()).toEqual({
      n: 2,
    });
  } finally {
    await f.close();
  }
});
test("invalid mixed-site lines roll back the entire draft", async () => {
  const f = await fixture();
  try {
    const c = await f.client();
    expect(
      (
        await c("/sites/cairo/purchases", "POST", {
          supplierId: "supplier1",
          lines: [
            { partId: "cairo-p1", quantity: 1, unitCost: 0 },
            { partId: "leeds-p1", quantity: 1, unitCost: 0 },
          ],
        })
      ).status,
    ).toBe(404);
    expect(
      f.db
        .prepare(
          "SELECT count(*) AS n FROM purchase_requests WHERE site_id='cairo'",
        )
        .get(),
    ).toEqual({ n: 0 });
  } finally {
    await f.close();
  }
});
