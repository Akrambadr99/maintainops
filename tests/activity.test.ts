import { test, expect } from "vitest";
import { fixture } from "./harness";
test("revoked-site notifications are neither disclosed nor writable after reauthentication", async () => {
  const f = await fixture();
  try {
    const c = await f.client();
    f.db
      .prepare(
        "INSERT INTO notifications(id,user_id,message,work_order_id) VALUES (?,?,?,?)",
      )
      .run(
        "notice-private",
        "viewer",
        "Cairo restricted maintenance detail",
        "cairo-w20",
      );
    let viewer = await f.client("viewer");
    expect((await viewer("/notifications")).data).toHaveLength(1);
    expect(
      (
        await c("/users/viewer", "PATCH", {
          role: "viewer",
          active: true,
          version: 1,
          siteIds: ["leeds"],
        })
      ).status,
    ).toBe(200);
    viewer = await f.client("viewer");
    expect((await viewer("/notifications")).data).toEqual([]);
    expect((await viewer("/notifications?page=1")).data.items).toEqual([]);
    expect(
      (await viewer("/notifications/notice-private", "PATCH", { read: true }))
        .status,
    ).toBe(404);
    expect(
      f.db
        .prepare("SELECT read_at FROM notifications WHERE id='notice-private'")
        .get(),
    ).toEqual({ read_at: null });
  } finally {
    await f.close();
  }
});
test("audit cursors cover dense historical timestamps without duplicates when newer events arrive", async () => {
  const f = await fixture();
  try {
    const c = await f.client();
    const insert = f.db.prepare(
      "INSERT INTO audit_events(id,site_id,actor_id,entity_type,entity_id,action,details,created_at) VALUES (?,'cairo','admin','asset','cairo-a1','updated',?,'2026-09-01 12:00:00')",
    );
    for (let i = 0; i < 155; i++)
      insert.run(
        `history-${String(i).padStart(4, "0")}`,
        JSON.stringify({
          previous: { name: "Before" },
          next: { name: `After ${i}` },
        }),
      );
    let result = (await c("/sites/cairo/audit?page=1&type=asset")).data;
    expect(result.items).toHaveLength(50);
    const seen = result.items.map((e: any) => e.id);
    insert.run(
      "history-newest",
      JSON.stringify({ next: { name: "Newer event" } }),
    );
    while (result.nextCursor) {
      result = (
        await c(
          "/sites/cairo/audit?page=1&type=asset&cursor=" +
            encodeURIComponent(result.nextCursor),
        )
      ).data;
      seen.push(...result.items.map((e: any) => e.id));
    }
    expect(seen).toHaveLength(155);
    expect(new Set(seen).size).toBe(155);
    expect(seen).not.toContain("history-newest");
    expect(
      (await c("/sites/cairo/audit?page=1&type=asset")).data.items[0].id,
    ).toBe("history-newest");
    expect((await c("/sites/cairo/audit?page=1&type=part")).data.items).toEqual(
      [],
    );
    expect((await c("/sites/cairo/audit?page=1&cursor=invalid")).status).toBe(
      400,
    );
    const viewer = await f.client("viewer");
    expect((await viewer("/sites/leeds/audit?page=1")).status).toBe(403);
  } finally {
    await f.close();
  }
});

test("site audit readers see local membership effects without another site's access map", async () => {
  const f = await fixture();
  try {
    const c = await f.client(),
      manager = await f.client("manager");
    await c("/users/viewer", "PATCH", {
      role: "viewer",
      active: true,
      version: 1,
      siteIds: ["cairo", "leeds"],
    });
    const local = (await manager("/sites/cairo/audit?page=1&type=user")).data
      .items[0];
    expect(JSON.parse(local.details).next).toEqual({
      role: "viewer",
      active: true,
      memberAtThisSite: true,
    });
    expect(local.details).not.toContain("leeds");
    const admin = (await c("/sites/cairo/audit?page=1&type=user")).data
      .items[0];
    expect(JSON.parse(admin.details).next.siteIds).toEqual(["cairo", "leeds"]);
  } finally {
    await f.close();
  }
});
