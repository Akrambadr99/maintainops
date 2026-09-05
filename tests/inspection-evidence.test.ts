import { test, expect } from "vitest";
import { randomUUID } from "node:crypto";
import { fixture } from "./harness";
test("procedure inspections preserve finding revisions and one corrective order across retries and later edits", async () => {
  const f = await fixture();
  try {
    const c = await f.client(),
      tech = await f.client("tech");
    const procedure = (
      await c("/sites/cairo/procedures", "POST", {
        title: "Pump safety inspection",
        steps: ["Guard secured", "Seal dry"],
      })
    ).data.id;
    const body = {
      procedureId: procedure,
      procedureVersion: 1,
      requestKey: randomUUID(),
      notes: "Observed leak during running check",
      dueDate: "2026-10-20",
      checks: [
        { passed: true, note: "Guard is secured" },
        { passed: false, note: "Oil leak at shaft seal" },
      ],
    };
    const before = f.db
      .prepare("SELECT count(*) AS n FROM work_orders")
      .get() as { n: number };
    const [first, retry] = await Promise.all([
      tech("/assets/cairo-a1/procedure-inspections", "POST", body),
      tech("/assets/cairo-a1/procedure-inspections", "POST", body),
    ]);
    expect(first.status).toBe(200);
    expect(retry.data).toEqual(first.data);
    expect(f.db.prepare("SELECT count(*) AS n FROM work_orders").get()).toEqual(
      { n: before.n + 1 },
    );
    await c(`/procedures/${procedure}`, "PATCH", {
      title: "Pump revised inspection",
      steps: ["Different requirement"],
      version: 1,
    });
    expect(
      (await tech("/assets/cairo-a1/procedure-inspections", "POST", body)).data,
    ).toEqual(first.data);
    expect(
      (
        await tech("/assets/cairo-a1/procedure-inspections", "POST", {
          ...body,
          requestKey: randomUUID(),
        })
      ).data.code,
    ).toBe("STALE_VERSION");
    expect(
      (
        await tech("/assets/cairo-a1/procedure-inspections", "POST", {
          ...body,
          notes: "Changed previous submission",
        })
      ).status,
    ).toBe(409);
    const records = (await c("/sites/cairo/inspections")).data,
      record = records.find((i: any) => i.id === first.data.id);
    expect(record.procedure_snapshot).toMatchObject({
      version: 1,
      title: "Pump safety inspection",
      checks: [
        { label: "Guard secured", passed: true },
        { label: "Seal dry", passed: false },
      ],
    });
    const work = (await c(`/work-orders/${first.data.workOrderId}`)).data;
    expect(work.inspections[0].procedure_snapshot).toEqual(
      record.procedure_snapshot,
    );
    expect(work.status).toBe("open");
  } finally {
    await f.close();
  }
});
test("inspection validation and late failure leave neither incomplete findings nor orphan work", async () => {
  const f = await fixture();
  try {
    const c = await f.client(),
      viewer = await f.client("viewer");
    const procedure = (
      await c("/sites/cairo/procedures", "POST", {
        title: "Inspect guard",
        steps: ["Guard secured"],
      })
    ).data.id;
    const input = {
      procedureId: procedure,
      procedureVersion: 1,
      requestKey: randomUUID(),
      notes: "Guard not securely fixed",
      dueDate: "2026-10-20",
      checks: [{ passed: false, note: "" }],
    };
    expect(
      (await viewer("/assets/cairo-a1/procedure-inspections", "POST", input))
        .status,
    ).toBe(403);
    expect(
      (await c("/assets/cairo-a1/procedure-inspections", "POST", input)).status,
    ).toBe(400);
    expect(
      (await c("/assets/leeds-a1/procedure-inspections", "POST", input)).status,
    ).toBe(404);
    input.checks[0].note = "Guard fastening missing";
    const before = f.db.prepare("SELECT count(*) AS n FROM work_orders").get();
    f.db.exec(
      "CREATE TRIGGER fail_inspection BEFORE INSERT ON inspections BEGIN SELECT RAISE(ABORT,'Injected finding failure'); END",
    );
    expect(
      (await c("/assets/cairo-a1/procedure-inspections", "POST", input)).status,
    ).toBe(409);
    expect(f.db.prepare("SELECT count(*) AS n FROM work_orders").get()).toEqual(
      before,
    );
    f.db.exec("DROP TRIGGER fail_inspection");
    input.checks[0].passed = true;
    expect(
      (await c("/assets/cairo-a1/procedure-inspections", "POST", input)).data
        .workOrderId,
    ).toBeNull();
  } finally {
    await f.close();
  }
});
