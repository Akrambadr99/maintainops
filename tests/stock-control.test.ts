import { test, expect } from "vitest";
import { randomUUID } from "node:crypto";
import { fixture } from "./harness";
test("physical counts reject changed snapshots and reserved shortages while recording zero variance", async () => {
  const f = await fixture();
  try {
    const c = await f.client(),
      part = async () =>
        (await c("/sites/cairo/parts")).data.find(
          (p: any) => p.id === "cairo-p1",
        );
    let p = await part();
    const count = {
      countedQuantity: p.on_hand,
      stockVersion: p.stock_version,
      reason: "Cycle count verified",
      requestKey: randomUUID(),
    };
    const first = await c(`/parts/${p.id}/count`, "POST", count);
    expect(first.status).toBe(200);
    expect((await c(`/parts/${p.id}/count`, "POST", count)).data.id).toBe(
      first.data.id,
    );
    expect((await c(`/parts/${p.id}/counts`)).data).toHaveLength(1);
    await c(`/parts/${p.id}/adjust`, "POST", {
      quantity: 1,
      reason: "Receipt correction",
    });
    await c(`/parts/${p.id}/adjust`, "POST", {
      quantity: -1,
      reason: "Reverse correction",
    });
    expect(
      (
        await c(`/parts/${p.id}/count`, "POST", {
          ...count,
          requestKey: randomUUID(),
        })
      ).data.code,
    ).toBe("STALE_VERSION");
    await c("/work-orders/cairo-w1/reservations", "POST", {
      partId: p.id,
      quantity: 2,
    });
    p = await part();
    expect(
      (
        await c(`/parts/${p.id}/count`, "POST", {
          ...count,
          countedQuantity: 1,
          stockVersion: p.stock_version,
          requestKey: randomUUID(),
        })
      ).status,
    ).toBe(409);
    const valid = {
      ...count,
      countedQuantity: 5,
      stockVersion: p.stock_version,
      requestKey: randomUUID(),
    };
    expect((await c(`/parts/${p.id}/count`, "POST", valid)).status).toBe(200);
    expect(await part()).toMatchObject({ on_hand: 5, available: 3 });
    expect(
      f.db
        .prepare(
          "SELECT sum(quantity) AS n FROM stock_movements WHERE part_id=?",
        )
        .get(p.id),
    ).toEqual({ n: 5 });
  } finally {
    await f.close();
  }
});
test("completed transfers conserve stock, preserve reservations, isolate sites and reject duplicate payload changes", async () => {
  const f = await fixture();
  try {
    const c = await f.client(),
      manager = await f.client("manager");
    const src = (await c("/sites/cairo/parts")).data.find(
        (p: any) => p.id === "cairo-p1",
      ),
      dst = (await c("/sites/leeds/parts")).data.find(
        (p: any) => p.id === "leeds-p1",
      );
    await c("/work-orders/cairo-w1/reservations", "POST", {
      partId: src.id,
      quantity: 2,
    });
    const input = {
      targetSiteId: "leeds",
      quantity: 2,
      stockVersion: src.stock_version,
      reason: "Emergency site replenishment",
      requestKey: randomUUID(),
    };
    expect((await c(`/parts/${src.id}/transfer`, "POST", input)).status).toBe(
      409,
    );
    input.quantity = 1;
    const first = await c(`/parts/${src.id}/transfer`, "POST", input);
    expect(first.status).toBe(200);
    expect((await c(`/parts/${src.id}/transfer`, "POST", input)).data.id).toBe(
      first.data.id,
    );
    expect(
      (await c(`/parts/${src.id}/transfer`, "POST", { ...input, quantity: 2 }))
        .status,
    ).toBe(409);
    expect(
      f.db
        .prepare(
          "SELECT sum(quantity) AS n,count(*) AS movements FROM stock_movements WHERE transfer_id=?",
        )
        .get(first.data.id),
    ).toEqual({ n: 0, movements: 2 });
    expect(
      f.db.prepare("SELECT on_hand FROM parts WHERE id=?").get(dst.id),
    ).toEqual({ on_hand: dst.on_hand + 1 });
    expect(
      (await c("/sites/cairo/parts")).data.find((p: any) => p.id === src.id)
        .available,
    ).toBe(0);
    f.db
      .prepare(
        "DELETE FROM user_sites WHERE user_id='manager' AND site_id='leeds'",
      )
      .run();
    expect(
      (await manager(`/parts/${src.id}/transfer`, "POST", input)).status,
    ).toBe(403);
    expect(
      (
        await c(`/parts/${src.id}/transfer`, "POST", {
          ...input,
          targetSiteId: "external",
        })
      ).status,
    ).toBe(404);
  } finally {
    await f.close();
  }
});
test("a failed transfer ledger write rolls back both site balances and transfer evidence", async () => {
  const f = await fixture();
  try {
    const c = await f.client(),
      p = (await c("/sites/cairo/parts")).data[0];
    const before = f.db
      .prepare("SELECT id,on_hand,stock_version FROM parts ORDER BY id")
      .all();
    f.db.exec(
      "CREATE TRIGGER fail_transfer BEFORE INSERT ON stock_movements WHEN NEW.transfer_id IS NOT NULL AND NEW.quantity>0 BEGIN SELECT RAISE(ABORT,'storage failure'); END",
    );
    expect(
      (
        await c(`/parts/${p.id}/transfer`, "POST", {
          targetSiteId: "leeds",
          quantity: 1,
          stockVersion: p.stock_version,
          reason: "Test rollback",
          requestKey: randomUUID(),
        })
      ).status,
    ).toBe(409);
    expect(
      f.db
        .prepare("SELECT id,on_hand,stock_version FROM parts ORDER BY id")
        .all(),
    ).toEqual(before);
    expect(
      f.db.prepare("SELECT count(*) AS n FROM stock_transfers").get(),
    ).toEqual({ n: 0 });
  } finally {
    await f.close();
  }
});
