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
      (await c(`/users/${uid}`, "PATCH", { role: "viewer", active: true }))
        .status,
    ).toBe(409);
    expect((await c(`/sites/${sid}/team`)).data[0].team).toBe("Workshop");
    expect(
      (await c("/users/admin", "PATCH", { role: "viewer", active: false }))
        .status,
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
