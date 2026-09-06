import { test, expect } from "vitest";
import { fixture } from "./harness";

test("asset retirement requires cleared obligations and retains lifecycle history", async () => {
  const f = await fixture();
  try {
    const c = await f.client();
    const a = (await c("/assets/cairo-a1")).data;
    const body = {
      name: a.name,
      tag: a.tag,
      category: a.category,
      locationId: a.location_id,
      serial: a.serial,
      warrantyUntil: a.warranty_until,
      status: "retired",
      version: a.version,
    };
    const blocked = await c("/assets/cairo-a1", "PATCH", body);
    expect(blocked.status).toBe(409);
    expect(blocked.data.code).toBe("ASSET_HAS_OBLIGATIONS");
    expect((await c("/assets/cairo-a1")).data.version).toBe(a.version);
    const fresh = await c("/sites/cairo/assets", "POST", {
      ...body,
      tag: "NEW-RETIRE",
      name: "Spare pump",
    });
    const path = `/assets/${fresh.data.id}`;
    expect(
      (
        await c(path, "PATCH", {
          ...body,
          tag: "NEW-RETIRE",
          name: "Spare pump",
          version: 1,
        })
      ).status,
    ).toBe(200);
    expect((await c(path)).data.history).toHaveLength(1);
    expect(
      (
        await c("/sites/cairo/work-orders", "POST", {
          assetId: fresh.data.id,
          title: "Cannot schedule retired pump",
          dueDate: "2026-10-01",
        })
      ).status,
    ).toBe(409);
    expect(
      (await c(path, "PATCH", { ...body, tag: "NEW-RETIRE", version: 1 })).data
        .code,
    ).toBe("STALE_VERSION");
    const viewer = await f.client("viewer"),
      outsider = await f.client("outsider");
    expect((await viewer(path, "PATCH", { ...body, version: 2 })).status).toBe(
      403,
    );
    expect((await outsider(path)).status).toBe(404);
  } finally {
    await f.close();
  }
});

test("paused plans cannot be resumed for a retired asset", async () => {
  const f = await fixture();
  try {
    const c = await f.client();
    const body = {
      name: "Reserve motor",
      tag: "RESERVE",
      category: "Motor",
      locationId: "cairo-loc1",
    };
    const asset = (await c("/sites/cairo/assets", "POST", body)).data.id;
    const plan = (
      await c("/sites/cairo/plans", "POST", {
        assetId: asset,
        title: "Monthly care",
        intervalDays: 30,
        nextDue: "2026-10-01",
      })
    ).data.id;
    expect(
      (
        await c(`/assets/${asset}`, "PATCH", {
          ...body,
          version: 1,
          status: "retired",
        })
      ).status,
    ).toBe(409);
    expect((await c(`/plans/${plan}`, "PATCH", { active: false })).status).toBe(
      200,
    );
    expect(
      (
        await c(`/assets/${asset}`, "PATCH", {
          ...body,
          version: 1,
          status: "retired",
        })
      ).status,
    ).toBe(200);
    expect((await c(`/plans/${plan}`, "PATCH", { active: true })).status).toBe(
      409,
    );
    expect(
      (
        await c(`/assets/${asset}`, "PATCH", {
          ...body,
          version: 2,
          status: "operational",
        })
      ).status,
    ).toBe(200);
    expect((await c(`/plans/${plan}`, "PATCH", { active: true })).status).toBe(
      200,
    );
  } finally {
    await f.close();
  }
});

test("asset hierarchies stay site-local, reject cycles, and protect active children", async () => {
  const f = await fixture();
  try {
    const c = await f.client();
    const create = async (tag: string, parentAssetId: string | null = null) =>
      c("/sites/cairo/assets", "POST", {
        name: tag,
        tag,
        category: "Drive train",
        locationId: "cairo-loc1",
        parentAssetId,
      });
    const parent = await create("LINE-01");
    const child = await create("LINE-01-MOTOR", parent.data.id);
    expect(child.status).toBe(200);
    expect((await c(`/assets/${parent.data.id}`)).data.children).toMatchObject([
      { id: child.data.id, tag: "LINE-01-MOTOR" },
    ]);
    expect((await c(`/assets/${child.data.id}`)).data.parent).toMatchObject({
      id: parent.data.id,
      tag: "LINE-01",
    });
    const parentRecord = (await c(`/assets/${parent.data.id}`)).data;
    expect(
      (
        await c(`/assets/${parent.data.id}`, "PATCH", {
          name: parentRecord.name,
          tag: parentRecord.tag,
          category: parentRecord.category,
          locationId: parentRecord.location_id,
          serial: parentRecord.serial,
          warrantyUntil: parentRecord.warranty_until,
          status: "retired",
          parentAssetId: null,
          version: parentRecord.version,
        })
      ).data.code,
    ).toBe("ASSET_HAS_OBLIGATIONS");
    const childRecord = (await c(`/assets/${child.data.id}`)).data;
    expect(
      (
        await c(`/assets/${parent.data.id}`, "PATCH", {
          name: parentRecord.name,
          tag: parentRecord.tag,
          category: parentRecord.category,
          locationId: parentRecord.location_id,
          serial: parentRecord.serial,
          warrantyUntil: parentRecord.warranty_until,
          status: parentRecord.status,
          parentAssetId: child.data.id,
          version: parentRecord.version,
        })
      ).data.code,
    ).toBe("ASSET_HIERARCHY_CYCLE");
    expect(
      (
        await c("/sites/leeds/assets", "POST", {
          name: "Invalid cross-site child",
          tag: "CROSS-PARENT",
          category: "Motor",
          locationId: "leeds-loc1",
          parentAssetId: parent.data.id,
        })
      ).status,
    ).toBe(404);
  } finally {
    await f.close();
  }
});
