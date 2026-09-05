import { test, expect } from "vitest";
import { fixture } from "./harness";

test("preventive generation snapshots ordered procedure revisions and preserves historical occurrences", async () => {
  const f = await fixture();
  try {
    const c = await f.client();
    const proc = await c("/sites/cairo/procedures", "POST", {
      title: "Pump service",
      steps: ["Isolate equipment", "Inspect seals", "Restore supply"],
    });
    expect(proc.status).toBe(200);
    const plan = await c("/sites/cairo/plans", "POST", {
      assetId: "cairo-a1",
      title: "Monthly pump",
      intervalDays: 30,
      nextDue: "2026-12-01",
      procedureId: proc.data.id,
    });
    expect(plan.status).toBe(200);
    const path = "/plans/" + plan.data.id;
    expect(
      (await c(path + "/generate", "POST", { through: "2026-12-01" })).data
        .generated,
    ).toBe(1);
    let p = (await c("/sites/cairo/plans")).data.find(
      (x: any) => x.id === plan.data.id,
    );
    const first = (await c("/work-orders/" + p.occurrences[0].id)).data;
    expect(first.procedure.version).toBe(1);
    expect(first.checklist.map((i: any) => i.label)).toEqual([
      "Verify equipment is safe to return to service",
      "Isolate equipment",
      "Inspect seals",
      "Restore supply",
    ]);
    expect(
      (
        await c("/procedures/" + proc.data.id, "PATCH", {
          title: "Pump care",
          steps: ["Lock out", "Measure seal wear"],
          version: 1,
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await c("/procedures/" + proc.data.id, "PATCH", {
          title: "Stale",
          steps: ["Wrong"],
          version: 1,
        })
      ).data.code,
    ).toBe("STALE_VERSION");
    expect(
      (await c(path + "/generate", "POST", { through: "2026-12-31" })).data
        .generated,
    ).toBe(1);
    expect(
      (await c(path + "/generate", "POST", { through: "2026-12-31" })).data
        .generated,
    ).toBe(0);
    p = (await c("/sites/cairo/plans")).data.find(
      (x: any) => x.id === plan.data.id,
    );
    expect(p.occurrences).toHaveLength(2);
    const second = (await c("/work-orders/" + p.occurrences[0].id)).data;
    expect(second.procedure.version).toBe(2);
    expect(second.checklist.map((i: any) => i.label)).toEqual([
      "Verify equipment is safe to return to service",
      "Lock out",
      "Measure seal wear",
    ]);
    expect((await c("/work-orders/" + first.id)).data.checklist).toEqual(
      first.checklist,
    );
    const config = {
      title: "Revised monthly",
      intervalDays: 60,
      nextDue: "2027-02-01",
      procedureId: proc.data.id,
      version: p.version,
    };
    expect(
      (
        await c(path + "/configuration", "PUT", {
          ...config,
          nextDue: "2026-12-31",
        })
      ).status,
    ).toBe(409);
    expect((await c(path + "/configuration", "PUT", config)).status).toBe(200);
    expect((await c(path + "/configuration", "PUT", config)).data.code).toBe(
      "STALE_VERSION",
    );
    const viewer = await f.client("viewer");
    expect(
      (
        await viewer("/sites/cairo/procedures", "POST", {
          title: "Denied",
          steps: ["No"],
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await c("/sites/leeds/plans", "POST", {
          assetId: "leeds-a1",
          title: "Foreign procedure",
          intervalDays: 30,
          nextDue: "2026-12-01",
          procedureId: proc.data.id,
        })
      ).status,
    ).toBe(404);
  } finally {
    await f.close();
  }
});
