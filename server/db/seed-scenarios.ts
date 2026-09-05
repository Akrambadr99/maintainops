import type { DB } from "./database";
// These operational records form one deterministic scenario, not fabricated Git history.
export function seedScenarios(db: DB) {
  for (const sid of ["cairo", "leeds", "porto"]) {
    db.prepare("UPDATE work_orders SET status='in_progress' WHERE id=?").run(
      `${sid}-w3`,
    );
    db.prepare("UPDATE work_orders SET status='blocked' WHERE id=?").run(
      `${sid}-w4`,
    );
    db.prepare("UPDATE work_orders SET status='cancelled' WHERE id=?").run(
      `${sid}-w24`,
    );
    db.prepare(
      "INSERT INTO reservations(id,work_order_id,part_id,quantity) VALUES (?,?,?,?)",
    ).run(`${sid}-reserved`, `${sid}-w5`, `${sid}-p3`, 2);
    for (const i of [20, 21, 22]) {
      const wid = `${sid}-w${i}`;
      db.prepare(
        "UPDATE work_orders SET status='completed',completed_at='2026-08-31 12:00:00',completion_note='Sensor replaced and safety interlocks verified' WHERE id=?",
      ).run(wid);
      db.prepare("UPDATE checklist_items SET done=1 WHERE work_order_id=?").run(
        wid,
      );
      db.prepare(
        "INSERT INTO reservations(id,work_order_id,part_id,quantity,status) VALUES (?,?,?,1,'consumed')",
      ).run(`${wid}-consumed`, wid, `${sid}-p8`);
      db.prepare("UPDATE parts SET on_hand=on_hand-1 WHERE id=?").run(
        `${sid}-p8`,
      );
      db.prepare(
        "INSERT INTO stock_movements(id,part_id,quantity,reason,work_order_id,actor_id) VALUES (?,?,-1,?,?,?)",
      ).run(
        `${wid}-movement`,
        `${sid}-p8`,
        "Maintenance consumption",
        wid,
        sid === "cairo" ? "tech" : "tech2",
      );
      db.prepare(
        "INSERT INTO asset_history(id,asset_id,work_order_id,summary) VALUES (?,?,?,?)",
      ).run(
        `${wid}-history`,
        `${sid}-a${i}`,
        wid,
        "Sensor replaced and safety interlocks verified",
      );
    }
    db.prepare(
      "INSERT INTO comments(id,work_order_id,author_id,body) VALUES (?,?,?,?)",
    ).run(
      `${sid}-comment`,
      `${sid}-w4`,
      "manager",
      "Awaiting supplier confirmation. Keep the equipment isolated until replacement parts arrive.",
    );
    db.prepare(
      "INSERT INTO bookings(id,work_order_id,technician_id,starts_at,ends_at) VALUES (?,?,?,?,?)",
    ).run(
      `${sid}-booking`,
      `${sid}-w3`,
      sid === "cairo" ? "tech" : "tech2",
      sid === "porto" ? "2026-09-10T13:00:00.000Z" : "2026-09-11T08:00:00.000Z",
      sid === "porto" ? "2026-09-10T15:00:00.000Z" : "2026-09-11T10:00:00.000Z",
    );
    db.prepare(
      "INSERT INTO inspections(id,asset_id,actor_id,result,notes) VALUES (?,?,?,?,?)",
    ).run(
      `${sid}-inspection`,
      `${sid}-a10`,
      "manager",
      "pass",
      "Emergency stops, guards and isolators checked. No defects observed.",
    );
    db.prepare("INSERT INTO meter_readings VALUES (?,?,?,?,?)").run(
      `${sid}-meter1`,
      `${sid}-a10`,
      "manager",
      1250,
      "2026-08-01T08:00:00.000Z",
    );
    db.prepare("INSERT INTO meter_readings VALUES (?,?,?,?,?)").run(
      `${sid}-meter2`,
      `${sid}-a10`,
      "manager",
      1402,
      "2026-08-31T08:00:00.000Z",
    );
    db.prepare(
      "INSERT INTO incidents(id,site_id,asset_id,reported_by,title,severity,work_order_id) VALUES (?,?,?,?,?,?,?)",
    ).run(
      `${sid}-incident`,
      sid,
      `${sid}-a4`,
      "manager",
      "Intermittent overload trip",
      "major",
      `${sid}-w4`,
    );
    db.prepare(
      "INSERT INTO audit_events(id,site_id,actor_id,entity_type,entity_id,action) VALUES (?,?,?,?,?,?)",
    ).run(
      `${sid}-audit`,
      sid,
      "manager",
      "inspection",
      `${sid}-inspection`,
      "pass",
    );
  }
  for (const [sid, status] of [
    ["leeds", "submitted"],
    ["porto", "approved"],
  ]) {
    const pid = `${sid}-purchase`;
    db.prepare(
      "INSERT INTO purchase_requests(id,site_id,supplier_id,requested_by,status,version) VALUES (?,?,?,?,?,?)",
    ).run(
      pid,
      sid,
      "supplier1",
      "manager",
      status,
      status === "approved" ? 3 : 2,
    );
    db.prepare(
      "INSERT INTO purchase_lines(id,request_id,part_id,quantity,unit_cost) VALUES (?,?,?,?,?)",
    ).run(`${pid}-line`, pid, `${sid}-p1`, 12, 1250);
    db.prepare(
      "INSERT INTO approvals(id,request_id,actor_id,decision,note) VALUES (?,?,?,?,?)",
    ).run(
      `${pid}-submit`,
      pid,
      "manager",
      "submitted",
      "Replenishment for September planned services",
    );
    if (status === "approved")
      db.prepare(
        "INSERT INTO approvals(id,request_id,actor_id,decision,note) VALUES (?,?,?,?,?)",
      ).run(
        `${pid}-approve`,
        pid,
        "admin",
        "approved",
        "Within the approved maintenance budget",
      );
  }
  db.exec(
    "INSERT OR IGNORE INTO incident_work_orders SELECT id,work_order_id FROM incidents WHERE work_order_id IS NOT NULL",
  );
  for (const table of [
    "work_orders",
    "asset_history",
    "reservations",
    "stock_movements",
    "purchase_requests",
    "approvals",
    "inspections",
    "incidents",
    "comments",
    "audit_events",
  ])
    db.prepare(`UPDATE ${table} SET created_at=?`).run("2026-08-31 12:00:00");
}
