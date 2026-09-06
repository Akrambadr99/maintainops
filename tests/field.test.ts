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

test("recorded incident downtime is closed explicitly and reported only for overlapping resolved intervals", async () => {
  const f = await fixture();
  try {
    const c = await f.client();
    const incident = await c("/assets/cairo-a1/incidents", "POST", {
      title: "Cooling system outage",
      severity: "critical",
      dueDate: "2026-09-15",
      downtimeStartedAt: "2026-09-01T23:30:00.000Z",
    });
    let work = (await c(`/work-orders/${incident.data.workOrderId}`)).data;
    await c(`/work-orders/${work.id}/transition`, "POST", {
      status: "in_progress",
      version: work.version,
    });
    work = (await c(`/work-orders/${work.id}`)).data;
    await c(
      `/work-orders/${work.id}/checklist/${work.checklist[0].id}`,
      "PATCH",
      {
        done: true,
        version: work.version,
      },
    );
    work = (await c(`/work-orders/${work.id}`)).data;
    await c(`/work-orders/${work.id}/transition`, "POST", {
      status: "completed",
      version: work.version,
      note: "Cooling restored after safe restart",
    });
    expect(
      (
        await c(`/incidents/${incident.data.id}/resolve`, "POST", {
          resolution: "Restored and monitored",
        })
      ).status,
    ).toBe(400);
    const resolved = await c(`/incidents/${incident.data.id}/resolve`, "POST", {
      resolution: "Restored and monitored",
      downtimeEndedAt: "2026-09-02T01:30:00.000Z",
      version: 1,
    });
    expect(resolved.status).toBe(200);
    const report = (
      await c("/sites/cairo/reports?from=2026-09-02&to=2026-09-02")
    ).data;
    expect(report.activity).toMatchObject({
      recordedDowntimeMinutes: 90,
      downtimeIncidents: 1,
    });
    expect(
      (await c("/sites/cairo/reports?from=2026-09-03&to=2026-09-03")).data
        .activity.recordedDowntimeMinutes,
    ).toBe(0);
  } finally {
    await f.close();
  }
});

test("cancelled corrective work can be replaced once while investigation and resolution remain traceable", async () => {
  const f = await fixture();
  try {
    const c = await f.client();
    const made = await c("/assets/cairo-a1/incidents", "POST", {
      title: "Pump overload",
      severity: "major",
      dueDate: "2026-10-01",
    });
    const path = "/incidents/" + made.data.id,
      old = "/work-orders/" + made.data.workOrderId;
    expect(
      (
        await c(path, "PATCH", {
          investigation: "Overload traced to bearing wear",
          version: 1,
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await c(path + "/corrective-work", "POST", {
          dueDate: "2026-10-02",
          version: 2,
        })
      ).status,
    ).toBe(409);
    expect(
      (
        await c(old + "/transition", "POST", {
          status: "cancelled",
          version: 1,
        })
      ).status,
    ).toBe(200);
    const replacement = await c(path + "/corrective-work", "POST", {
      dueDate: "2026-10-02",
      version: 2,
    });
    expect(replacement.status).toBe(200);
    expect(
      (
        await c(path + "/corrective-work", "POST", {
          dueDate: "2026-10-02",
          version: 2,
        })
      ).data.code,
    ).toBe("STALE_VERSION");
    const incident = (await c("/sites/cairo/incidents")).data.find(
      (i: any) => i.id === made.data.id,
    );
    expect(incident.workHistory).toHaveLength(2);
    expect(incident.investigation).toContain("bearing wear");
    expect(incident.status).toBe("open");
    const wid = "/work-orders/" + replacement.data.workOrderId;
    let w = (await c(wid)).data;
    await c(wid + "/transition", "POST", {
      status: "in_progress",
      version: w.version,
    });
    w = (await c(wid)).data;
    await c(wid + "/checklist/" + w.checklist[0].id, "PATCH", {
      done: true,
      version: w.version,
    });
    w = (await c(wid)).data;
    expect(
      (
        await c(wid + "/transition", "POST", {
          status: "completed",
          version: w.version,
          note: "Bearing replaced and verified",
        })
      ).status,
    ).toBe(200);
    expect(
      (await c("/sites/cairo/incidents")).data.find(
        (i: any) => i.id === made.data.id,
      ).status,
    ).toBe("open");
    expect(
      (
        await c(path + "/resolve", "POST", {
          resolution: "Root cause corrected",
          version: 3,
        })
      ).status,
    ).toBe(200);
    const resolved = (await c("/sites/cairo/incidents")).data.find(
      (i: any) => i.id === made.data.id,
    );
    expect(resolved.resolved_by).toBe("admin");
    expect(resolved.resolved_at).toBeTruthy();
    expect(
      (
        await c(path, "PATCH", {
          investigation: "Overwrite closed record",
          version: 4,
        })
      ).status,
    ).toBe(409);
    expect((await c(old)).data.incidents[0].status).toBe("resolved");
  } finally {
    await f.close();
  }
});

test("explicit meter thresholds create one linked work order and never replay on later readings or re-enable", async () => {
  const f = await fixture();
  try {
    const c = await f.client(),
      tech = await f.client("tech");
    const made = await c("/sites/cairo/meter-rules", "POST", {
      assetId: "cairo-a1",
      title: "Service at 20 hours",
      threshold: 20,
      leadDays: 3,
    });
    expect(made.status).toBe(200);
    for (const [recordedAt, value] of [
      ["2026-01-01T00:00:00Z", 10],
      ["2026-01-02T00:00:00Z", 20],
      ["2026-01-03T00:00:00Z", 25],
    ])
      expect(
        (await tech("/assets/cairo-a1/meters", "POST", { recordedAt, value }))
          .status,
      ).toBe(200);
    let rule = (await c("/sites/cairo/meter-rules")).data[0];
    expect(rule.work_order_id).toBeTruthy();
    expect(rule.reading_id).toBeTruthy();
    const wid = rule.work_order_id;
    expect((await c("/work-orders/" + wid)).data.title).toBe(
      "Service at 20 hours",
    );
    expect(
      (
        await c("/meter-rules/" + rule.id, "PATCH", {
          active: false,
          version: rule.version,
        })
      ).status,
    ).toBe(200);
    rule = (await c("/sites/cairo/meter-rules")).data[0];
    expect(
      (
        await c("/meter-rules/" + rule.id, "PATCH", {
          active: true,
          version: rule.version,
        })
      ).status,
    ).toBe(200);
    await tech("/assets/cairo-a1/meters", "POST", {
      recordedAt: "2026-01-04T00:00:00Z",
      value: 30,
    });
    expect((await c("/sites/cairo/meter-rules")).data[0].work_order_id).toBe(
      wid,
    );
    expect(
      f.db
        .prepare(
          "SELECT count(*) AS n FROM work_orders WHERE title='Service at 20 hours'",
        )
        .get(),
    ).toEqual({ n: 1 });
    expect(
      (
        await tech("/sites/cairo/meter-rules", "POST", {
          assetId: "cairo-a1",
          title: "Denied",
          threshold: 50,
          leadDays: 1,
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await c("/sites/leeds/meter-rules", "POST", {
          assetId: "cairo-a1",
          title: "Wrong site",
          threshold: 50,
          leadDays: 1,
        })
      ).status,
    ).toBe(404);
  } finally {
    await f.close();
  }
});
