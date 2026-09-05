import { test, expect } from "vitest";
import { fixture } from "./harness";

test("material requirements govern reservations completion and cancellation without duplicate consumption", async () => {
  const f = await fixture();
  try {
    const c = await f.client(),
      tech = await f.client("tech");
    const path = "/work-orders/cairo-w1",
      material = path + "/materials/cairo-p1";
    expect((await c(material, "PUT", { quantity: 4, version: 1 })).status).toBe(
      200,
    );
    expect(
      (
        await tech(material + "/reservation", "PUT", {
          quantity: 4,
          version: 2,
        })
      ).status,
    ).toBe(409);
    expect(
      (
        await tech(material + "/reservation", "PUT", {
          quantity: 2,
          version: 2,
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await tech(material + "/reservation", "PUT", {
          quantity: 2,
          version: 2,
        })
      ).data.code,
    ).toBe("STALE_VERSION");
    expect((await c(material, "PUT", { quantity: 1, version: 3 })).status).toBe(
      409,
    );
    expect(
      (
        await c("/parts/cairo-p1/adjust", "POST", {
          quantity: 3,
          reason: "Delivery received",
        })
      ).status,
    ).toBe(200);
    expect((await c(path)).data.materials[0]).toMatchObject({
      required: 4,
      reserved: 2,
      consumed: 0,
      available: 4,
    });
    expect(
      (
        await tech(path + "/transition", "POST", {
          status: "in_progress",
          version: 3,
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await tech(path + "/transition", "POST", {
          status: "completed",
          version: 4,
          note: "Cannot complete shortage",
        })
      ).data.code,
    ).toBe("MATERIALS_NOT_READY");
    expect(
      (
        await tech(material + "/reservation", "PUT", {
          quantity: 4,
          version: 4,
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await tech(path + "/reservations", "POST", {
          partId: "cairo-p1",
          quantity: 1,
        })
      ).status,
    ).toBe(409);
    let work = (await c(path)).data;
    for (const item of work.checklist) {
      expect(
        (
          await tech(path + "/checklist/" + item.id, "PATCH", {
            done: true,
            version: work.version,
          })
        ).status,
      ).toBe(200);
      work = (await c(path)).data;
    }
    const done = {
      status: "completed",
      version: work.version,
      note: "All materials installed and verified",
    };
    expect((await tech(path + "/transition", "POST", done)).status).toBe(200);
    expect((await tech(path + "/transition", "POST", done)).status).toBe(409);
    expect((await c(path)).data.materials[0]).toMatchObject({
      required: 4,
      reserved: 0,
      consumed: 4,
      available: 2,
    });
    const made = await c("/sites/cairo/work-orders", "POST", {
      assetId: "cairo-a1",
      title: "Cancel material need",
      dueDate: "2026-10-01",
    });
    const next = "/work-orders/" + made.data.id;
    expect(
      (
        await c(next + "/materials/cairo-p1", "PUT", {
          quantity: 2,
          version: 1,
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await c(next + "/materials/cairo-p1/reservation", "PUT", {
          quantity: 2,
          version: 2,
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await c(next + "/transition", "POST", {
          status: "cancelled",
          version: 3,
        })
      ).status,
    ).toBe(200);
    expect((await c(next)).data.materials[0]).toMatchObject({
      required: 2,
      reserved: 0,
      consumed: 0,
      available: 2,
    });
  } finally {
    await f.close();
  }
});

test("requirement and reservation mutations reject wrong roles sites and late transactional failures", async () => {
  const f = await fixture();
  try {
    const c = await f.client(),
      tech = await f.client("tech"),
      viewer = await f.client("viewer");
    const base = "/work-orders/cairo-w1/materials/";
    expect(
      (await tech(base + "cairo-p1", "PUT", { quantity: 2, version: 1 }))
        .status,
    ).toBe(403);
    expect(
      (await c(base + "leeds-p1", "PUT", { quantity: 2, version: 1 })).status,
    ).toBe(404);
    await c(base + "cairo-p1", "PUT", { quantity: 2, version: 1 });
    expect(
      (
        await viewer(base + "cairo-p1/reservation", "PUT", {
          quantity: 2,
          version: 2,
        })
      ).status,
    ).toBe(403);
    f.db.exec(
      "CREATE TRIGGER fail_material_audit BEFORE INSERT ON audit_events WHEN NEW.action='material_reservation_changed' BEGIN SELECT RAISE(ABORT,'Injected storage failure'); END",
    );
    expect(
      (
        await c(base + "cairo-p1/reservation", "PUT", {
          quantity: 2,
          version: 2,
        })
      ).status,
    ).toBe(409);
    const work = (await c("/work-orders/cairo-w1")).data;
    expect(work.version).toBe(2);
    expect(work.materials[0].reserved).toBe(0);
  } finally {
    await f.close();
  }
});
