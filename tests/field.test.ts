import { test, expect } from "vitest";
import { fixture } from "./harness";
test("failed inspections create corrective work and passing inspections do not", async () => {
  const f = await fixture();
  try {
    const c = await f.client("tech");
    const fail = await c("/assets/cairo-a1/inspections", "POST", {
      result: "fail",
      notes: "Seal is leaking under load",
      dueDate: "2026-09-15",
    });
    expect(fail.status).toBe(200);
    expect(
      (await c(`/work-orders/${fail.data.workOrderId}`)).data.priority,
    ).toBe("high");
    const pass = await c("/assets/cairo-a2/inspections", "POST", {
      result: "pass",
      notes: "All guards and seals intact",
      dueDate: "2026-09-15",
    });
    expect(pass.data.workOrderId).toBeNull();
  } finally {
    await f.close();
  }
});
test("backdated meter entries must fit both historical neighbors", async () => {
  const f = await fixture();
  try {
    const c = await f.client("tech");
    for (const [at, value] of [
      ["2026-01-01T00:00:00Z", 10],
      ["2026-01-03T00:00:00Z", 30],
    ])
      expect(
        (await c("/assets/cairo-a1/meters", "POST", { recordedAt: at, value }))
          .status,
      ).toBe(200);
    expect(
      (
        await c("/assets/cairo-a1/meters", "POST", {
          recordedAt: "2026-01-02T00:00:00Z",
          value: 40,
        })
      ).status,
    ).toBe(409);
    expect(
      (
        await c("/assets/cairo-a1/meters", "POST", {
          recordedAt: "2026-01-02T00:00:00Z",
          value: 20,
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await c("/assets/cairo-a1/meters", "POST", {
          recordedAt: "2026-01-02T00:00:00Z",
          value: 20,
        })
      ).status,
    ).toBe(409);
  } finally {
    await f.close();
  }
});
test("incident cannot resolve before corrective work completion", async () => {
  const f = await fixture();
  try {
    const c = await f.client();
    const i = await c("/assets/cairo-a1/incidents", "POST", {
      title: "Unexpected shutdown",
      severity: "major",
      dueDate: "2026-09-15",
    });
    expect(i.status).toBe(200);
    expect(
      (
        await c(`/incidents/${i.data.id}/resolve`, "POST", {
          resolution: "Investigated and repaired",
        })
      ).status,
    ).toBe(409);
    const w = (await c(`/work-orders/${i.data.workOrderId}`)).data;
    await c(`/work-orders/${w.id}/transition`, "POST", {
      status: "in_progress",
      version: 1,
    });
    await c(`/work-orders/${w.id}/checklist/${w.checklist[0].id}`, "PATCH", {
      done: true,
      version: 2,
    });
    await c(`/work-orders/${w.id}/transition`, "POST", {
      status: "completed",
      version: 3,
      note: "Replaced failed relay and tested",
    });
    expect(
      (
        await c(`/incidents/${i.data.id}/resolve`, "POST", {
          resolution: "Relay fault corrected",
        })
      ).status,
    ).toBe(200);
  } finally {
    await f.close();
  }
});
