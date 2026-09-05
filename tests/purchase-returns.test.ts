import { test, expect } from "vitest";
import { fixture } from "./harness";
test("supplier archive preserves commitments and revision history while blocking new requests", async () => {
  const f = await fixture();
  try {
    const c = await f.client(),
      manager = await f.client("manager"),
      viewer = await f.client("viewer");
    const input = {
      supplierId: "supplier1",
      lines: [{ partId: "cairo-p1", quantity: 2, unitCost: 500 }],
    };
    const draft = (await c("/sites/cairo/purchases", "POST", input)).data.id;
    const commitment = (await c("/sites/cairo/purchases", "POST", input)).data
      .id;
    await c(`/purchases/${commitment}/decision`, "POST", {
      decision: "submitted",
      version: 1,
      note: "Needed for scheduled maintenance",
    });
    const s = (await c("/suppliers")).data.find(
        (s: any) => s.id === "supplier1",
      ),
      edit = {
        name: s.name,
        email: "new-orders@example.test",
        leadDays: 12,
        active: false,
        version: s.version,
      };
    expect((await viewer("/suppliers/supplier1", "PATCH", edit)).status).toBe(
      403,
    );
    expect((await c("/suppliers/supplier1", "PATCH", edit)).status).toBe(200);
    expect((await c("/suppliers/supplier1", "PATCH", edit)).data.code).toBe(
      "STALE_VERSION",
    );
    expect((await c("/sites/cairo/purchases", "POST", input)).status).toBe(409);
    expect(
      (
        await c(`/purchases/${draft}/decision`, "POST", {
          decision: "submitted",
          version: 1,
          note: "Submit old draft",
        })
      ).status,
    ).toBe(409);
    expect(
      (
        await manager(`/purchases/${commitment}/decision`, "POST", {
          decision: "approved",
          version: 2,
          note: "Honor submitted commitment",
        })
      ).status,
    ).toBe(200);
    const p = (await c("/sites/cairo/purchases")).data.find(
      (p: any) => p.id === commitment,
    );
    expect(
      (
        await c(`/purchases/${p.id}/receive`, "POST", {
          lineId: p.lines[0].id,
          quantity: 2,
          version: p.version,
        })
      ).status,
    ).toBe(200);
    expect(
      (await c("/suppliers/supplier1/history")).data[0].details.previous.email,
    ).toBe(s.email);
  } finally {
    await f.close();
  }
});
test("returns preserve receipt evidence, reopen replacement quantities, protect reservations and reject replay", async () => {
  const f = await fixture();
  try {
    const c = await f.client(),
      manager = await f.client("manager");
    const id = (
      await c("/sites/cairo/purchases", "POST", {
        supplierId: "supplier1",
        lines: [{ partId: "cairo-p1", quantity: 2, unitCost: 500 }],
      })
    ).data.id;
    await c(`/purchases/${id}/decision`, "POST", {
      decision: "submitted",
      version: 1,
      note: "Replace service stock",
    });
    await manager(`/purchases/${id}/decision`, "POST", {
      decision: "approved",
      version: 2,
      note: "Approved replacement",
    });
    const get = async () =>
      (await c("/sites/cairo/purchases")).data.find((p: any) => p.id === id);
    let p = await get();
    const lineId = p.lines[0].id;
    await c(`/purchases/${id}/receive`, "POST", {
      lineId,
      quantity: 2,
      version: 3,
    });
    p = await get();
    expect(p.status).toBe("received");
    const input = {
      lineId,
      quantity: 1,
      reason: "Damaged seal, replacement agreed",
      version: p.version,
    };
    await c("/work-orders/cairo-w1/reservations", "POST", {
      partId: "cairo-p1",
      quantity: 5,
    });
    expect((await c(`/purchases/${id}/return`, "POST", input)).status).toBe(
      409,
    );
    const reservation = (await c("/work-orders/cairo-w1")).data.reservations[0];
    await c(`/reservations/${reservation.id}`, "DELETE");
    f.db.exec(
      "CREATE TRIGGER reject_return BEFORE INSERT ON stock_movements WHEN NEW.reason LIKE 'Purchase return%' BEGIN SELECT RAISE(ABORT,'Injected failure'); END",
    );
    expect((await c(`/purchases/${id}/return`, "POST", input)).status).toBe(
      409,
    );
    expect((await get()).returns).toHaveLength(0);
    expect((await get()).lines[0].received).toBe(2);
    f.db.exec("DROP TRIGGER reject_return");
    expect((await c(`/purchases/${id}/return`, "POST", input)).status).toBe(
      200,
    );
    expect((await c(`/purchases/${id}/return`, "POST", input)).data.code).toBe(
      "STALE_VERSION",
    );
    p = await get();
    expect(p.status).toBe("approved");
    expect(p.lines[0].received).toBe(1);
    expect(p.receipts).toHaveLength(1);
    expect(p.returns).toHaveLength(1);
    expect(
      (
        await c(`/purchases/${id}/receive`, "POST", {
          lineId,
          quantity: 2,
          version: p.version,
        })
      ).status,
    ).toBe(409);
    expect(
      (
        await c(`/purchases/${id}/receive`, "POST", {
          lineId,
          quantity: 1,
          version: p.version,
        })
      ).status,
    ).toBe(200);
    p = await get();
    expect(p.status).toBe("received");
    expect(
      p.receipts.reduce((n: number, r: any) => n + r.quantity, 0) -
        p.returns.reduce((n: number, r: any) => n + r.quantity, 0),
    ).toBe(p.lines[0].received);
    expect(
      f.db.prepare("SELECT on_hand FROM parts WHERE id='cairo-p1'").get(),
    ).toEqual({ on_hand: 5 });
  } finally {
    await f.close();
  }
});
