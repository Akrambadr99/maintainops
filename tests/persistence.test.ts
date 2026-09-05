import { test, expect } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fixture } from "./harness";
import { openDatabase } from "../server/db/database";
test("committed data survives server restart and consistent backup restore", async () => {
  const dir = mkdtempSync(join(tmpdir(), "maintainops-persistence-")),
    path = join(dir, "original.sqlite"),
    backup = join(dir, "backup.sqlite");
  const f = await fixture(path);
  const c = await f.client();
  const made = await c("/sites/cairo/assets", "POST", {
    name: "Persistent pump",
    tag: "PERSIST-1",
    category: "Hydraulic",
    locationId: "cairo-loc1",
  });
  expect(made.status).toBe(200);
  await f.db.backup(backup);
  await f.close();
  const restarted = await fixture(path, false);
  try {
    const after = await restarted.client();
    expect((await after(`/assets/${made.data.id}`)).data.name).toBe(
      "Persistent pump",
    );
    const copy = openDatabase(backup);
    try {
      expect(copy.pragma("integrity_check", { simple: true })).toBe("ok");
      expect(
        copy.prepare("SELECT name FROM assets WHERE id=?").get(made.data.id),
      ).toEqual({ name: "Persistent pump" });
    } finally {
      copy.close();
    }
  } finally {
    await restarted.close();
  }
});
test("a late audit failure rolls back status stock consumption and history together", async () => {
  const f = await fixture();
  try {
    const c = await f.client();
    await c("/work-orders/cairo-w1/reservations", "POST", {
      partId: "cairo-p1",
      quantity: 2,
    });
    await c("/work-orders/cairo-w1/transition", "POST", {
      status: "in_progress",
      version: 1,
    });
    f.db
      .prepare("UPDATE checklist_items SET done=1 WHERE work_order_id=?")
      .run("cairo-w1");
    f.db.exec(
      "CREATE TRIGGER reject_completion BEFORE INSERT ON audit_events WHEN NEW.action='completed' BEGIN SELECT RAISE(ABORT, 'Injected storage failure'); END",
    );
    expect(
      (
        await c("/work-orders/cairo-w1/transition", "POST", {
          status: "completed",
          version: 2,
          note: "Verified repair is complete",
        })
      ).status,
    ).toBe(409);
    expect(
      f.db.prepare("SELECT on_hand FROM parts WHERE id=?").get("cairo-p1"),
    ).toEqual({ on_hand: 3 });
    expect(
      f.db.prepare("SELECT status FROM work_orders WHERE id=?").get("cairo-w1"),
    ).toEqual({ status: "in_progress" });
    expect(
      f.db
        .prepare(
          "SELECT count(*) AS n FROM asset_history WHERE work_order_id=?",
        )
        .get("cairo-w1"),
    ).toEqual({ n: 0 });
  } finally {
    await f.close();
  }
});
test("seed ledger reconciles and completed records have required evidence", async () => {
  const f = await fixture();
  try {
    expect(
      f.db
        .prepare(
          "SELECT p.id FROM parts p LEFT JOIN stock_movements m ON m.part_id=p.id GROUP BY p.id HAVING p.on_hand!=sum(m.quantity)",
        )
        .all(),
    ).toEqual([]);
    expect(
      f.db
        .prepare(
          "SELECT w.id FROM work_orders w WHERE w.status='completed' AND (NOT EXISTS(SELECT 1 FROM asset_history h WHERE h.work_order_id=w.id) OR EXISTS(SELECT 1 FROM checklist_items i WHERE i.work_order_id=w.id AND i.required=1 AND i.done=0))",
        )
        .all(),
    ).toEqual([]);
    expect(f.db.pragma("foreign_key_check")).toEqual([]);
  } finally {
    await f.close();
  }
});
