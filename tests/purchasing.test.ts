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

test("linked multi-line draft edits are atomic, revision checked and locked after submission", async () => {
  const f = await fixture();
  try {
    const c = await f.client(),
      reviewer = await f.client("manager");
    const body = {
      supplierId: "supplier1",
      workOrderId: "cairo-w1",
      lines: [
        { partId: "cairo-p1", quantity: 5, unitCost: 100 },
        { partId: "cairo-p2", quantity: 2, unitCost: 300 },
      ],
    };
    const made = await c("/sites/cairo/purchases", "POST", body);
    expect(made.status).toBe(200);
    const path = `/purchases/${made.data.id}`;
    expect((await c("/work-orders/cairo-w1")).data.purchases).toHaveLength(1);
    const original = (await c("/sites/cairo/purchases")).data.find(
      (p: any) => p.id === made.data.id,
    );
    expect(
      (
        await c(path, "PATCH", {
          ...body,
          version: 1,
          lines: [
            { partId: "cairo-p1", quantity: 8, unitCost: 100 },
            { partId: "leeds-p1", quantity: 1, unitCost: 2 },
          ],
        })
      ).status,
    ).toBe(404);
    const unchanged = (await c("/sites/cairo/purchases")).data.find(
      (p: any) => p.id === made.data.id,
    );
    expect(unchanged.lines).toEqual(original.lines);
    expect(unchanged.version).toBe(1);
    expect(
      (
        await c(path, "PATCH", {
          ...body,
          version: 1,
          lines: [body.lines[0], body.lines[0]],
        })
      ).status,
    ).toBe(400);
    expect(
      (await c(path, "PATCH", { ...body, version: 1, workOrderId: "leeds-w1" }))
        .status,
    ).toBe(404);
    expect(
      (
        await c(path, "PATCH", {
          ...body,
          version: 1,
          lines: [{ ...body.lines[0], quantity: 3 }, body.lines[1]],
        })
      ).status,
    ).toBe(200);
    expect((await c(path, "PATCH", { ...body, version: 1 })).data.code).toBe(
      "STALE_VERSION",
    );
    expect(
      (
        await c(path + "/decision", "POST", {
          decision: "submitted",
          version: 2,
          note: "Supply maintenance work",
        })
      ).status,
    ).toBe(200);
    expect((await c(path, "PATCH", { ...body, version: 3 })).status).toBe(409);
    expect(
      (
        await reviewer(path + "/decision", "POST", {
          decision: "approved",
          version: 3,
          note: "Independent approval",
        })
      ).status,
    ).toBe(200);
    const approved = (await c("/sites/cairo/purchases")).data.find(
      (p: any) => p.id === made.data.id,
    );
    const line = approved.lines.find((l: any) => l.part_id === "cairo-p1");
    expect(
      (
        await c(path + "/receive", "POST", {
          lineId: line.id,
          quantity: 2,
          version: 4,
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await c(path + "/receive", "POST", {
          lineId: line.id,
          quantity: 2,
          version: 4,
        })
      ).status,
    ).toBe(409);
    expect((await c("/work-orders/cairo-w1")).data.reservations).toHaveLength(
      0,
    );
    expect(
      (await c("/sites/cairo/parts")).data.find((p: any) => p.id === "cairo-p1")
        .available,
    ).toBe(5);
    expect(
      (await c("/sites/cairo/purchases")).data.find(
        (p: any) => p.id === made.data.id,
      ).status,
    ).toBe("approved");
    const viewer = await f.client("viewer");
    expect((await viewer(path, "PATCH", { ...body, version: 5 })).status).toBe(
      403,
    );
  } finally {
    await f.close();
  }
});
