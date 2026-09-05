import { test, expect } from "vitest";
import { fixture } from "./harness";
test("a new site can be configured and operated through the API", async () => {
  const f = await fixture();
  try {
    const c = await f.client();
    const sid = (
      await c("/sites", "POST", {
        name: "Lyon Repair Center",
        timezone: "Europe/Paris",
      })
    ).data.id;
    const lid = (
      await c(`/sites/${sid}/locations`, "POST", { name: "Service bay" })
    ).data.id;
    const uid = (
      await c("/users", "POST", {
        name: "New Technician",
        email: "new@maintainops.test",
        password: "Test-new-user-password",
        role: "technician",
        siteIds: [sid],
      })
    ).data.id;
    const tid = (await c(`/sites/${sid}/teams`, "POST", { name: "Workshop" }))
      .data.id;
    expect(
      (await c(`/teams/${tid}/members`, "POST", { userId: uid })).status,
    ).toBe(200);
    const aid = (
      await c(`/sites/${sid}/assets`, "POST", {
        tag: "NEW-1",
        name: "Bench press",
        category: "Hydraulic",
        locationId: lid,
      })
    ).data.id;
    const wid = (
      await c(`/sites/${sid}/work-orders`, "POST", {
        assetId: aid,
        title: "Commission bench press",
        dueDate: "2026-09-10",
      })
    ).data.id;
    expect(
      (
        await c(`/work-orders/${wid}/assignment`, "POST", {
          assigneeId: uid,
          version: 1,
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await c(`/users/${uid}`, "PATCH", {
          role: "viewer",
          active: true,
          version: 1,
        })
      ).status,
    ).toBe(409);
    expect((await c(`/sites/${sid}/team`)).data[0].team).toBe("Workshop");
    expect(
      (
        await c("/users/admin", "PATCH", {
          role: "viewer",
          active: false,
          version: 1,
        })
      ).status,
    ).toBe(409);
  } finally {
    await f.close();
  }
});
test("site members remain visible before joining a team at that site", async () => {
  const f = await fixture();
  try {
    const c = await f.client();
    await c("/sites/leeds/members", "POST", { userId: "tech" });
    expect(
      (await c("/sites/leeds/team")).data.some((u: any) => u.id === "tech"),
    ).toBe(true);
    const t = await f.client("tech");
    expect((await t("/users")).status).toBe(403);
  } finally {
    await f.close();
  }
});

test("site access revisions prevent lost updates, retain history and invalidate revoked sessions", async () => {
  const f = await fixture();
  try {
    const c = await f.client(),
      v = await f.client("viewer"),
      manager = await f.client("manager");
    let viewer = (await c("/users")).data.find((u: any) => u.id === "viewer");
    expect(viewer.siteIds).toEqual(["cairo"]);
    expect(
      (
        await manager("/users/viewer", "PATCH", {
          role: "viewer",
          active: true,
          version: viewer.version,
          siteIds: ["leeds"],
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await c("/users/viewer", "PATCH", {
          role: "viewer",
          active: true,
          version: viewer.version,
          siteIds: ["external"],
        })
      ).status,
    ).toBe(404);
    expect((await v("/sites/cairo/team")).status).toBe(200);
    expect(
      (
        await c("/users/viewer", "PATCH", {
          role: "viewer",
          active: true,
          version: viewer.version,
          siteIds: ["leeds"],
        })
      ).status,
    ).toBe(200);
    expect((await v("/sites")).status).toBe(401);
    const renewed = await f.client("viewer");
    expect((await renewed("/sites/cairo/team")).status).toBe(403);
    expect((await renewed("/sites")).data.map((s: any) => s.id)).toEqual([
      "leeds",
    ]);
    expect(
      f.db.prepare("SELECT 1 FROM team_members WHERE user_id='viewer'").get(),
    ).toBeUndefined();
    expect(
      (
        await c("/users/viewer", "PATCH", {
          role: "manager",
          active: true,
          version: viewer.version,
          siteIds: ["cairo"],
        })
      ).data.code,
    ).toBe("STALE_VERSION");
    viewer = (await c("/users")).data.find((u: any) => u.id === "viewer");
    expect(
      (
        await c("/users/viewer", "PATCH", {
          role: "viewer",
          active: true,
          version: viewer.version,
          siteIds: [],
        })
      ).status,
    ).toBe(400);
    const technician = (await c("/users")).data.find(
      (u: any) => u.id === "tech",
    );
    expect(
      (
        await c("/users/tech", "PATCH", {
          role: "technician",
          active: true,
          version: technician.version,
          siteIds: ["leeds"],
        })
      ).status,
    ).toBe(409);
    expect(
      f.db
        .prepare(
          "SELECT count(*) AS n FROM audit_events WHERE entity_id='viewer' AND action='access_updated'",
        )
        .get(),
    ).toEqual({ n: 2 });
  } finally {
    await f.close();
  }
});
test("site managers maintain team names and membership without altering work ownership", async () => {
  const f = await fixture();
  try {
    const c = await f.client("manager"),
      tech = await f.client("tech");
    let t = (await c("/sites/cairo/teams")).data[0];
    expect(
      (
        await tech(`/teams/${t.id}`, "PATCH", {
          name: "Reliability",
          version: t.version,
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await c(`/teams/${t.id}`, "PATCH", {
          name: "Reliability",
          version: t.version,
        })
      ).status,
    ).toBe(200);
    expect(
      (await c(`/teams/${t.id}/members/tech`, "DELETE", { version: t.version }))
        .data.code,
    ).toBe("STALE_VERSION");
    t = (await c("/sites/cairo/teams")).data[0];
    expect(
      (await c(`/teams/${t.id}/members/tech`, "DELETE", { version: t.version }))
        .status,
    ).toBe(200);
    expect(
      (await c("/sites/cairo/team")).data.find((u: any) => u.id === "tech")
        .team,
    ).toBeNull();
    expect((await c("/work-orders/cairo-w1")).data.assignee_id).toBe("tech");
  } finally {
    await f.close();
  }
});
