import type { DB } from "./database";
import { hashPassword } from "../auth";
import { seedScenarios } from "./seed-scenarios";
export function seed(db: DB, password: string) {
  if (password.length < 12)
    throw new Error("SEED_PASSWORD must contain at least 12 characters");
  if (db.prepare("SELECT 1 FROM organizations LIMIT 1").get())
    throw new Error(
      "Seed requires an empty database; existing data is preserved",
    );
  db.transaction(() => {
    db.prepare("INSERT INTO organizations VALUES (?,?)").run(
      "northstar",
      "Northstar Facilities",
    );
    db.prepare("INSERT INTO organizations VALUES (?,?)").run(
      "other",
      "Independent Services",
    );
    const users = [
      ["admin", "Amira Hassan", "admin"],
      ["manager", "Daniel Reed", "manager"],
      ["tech", "Leila Mansour", "technician"],
      ["tech2", "Omar Chen", "technician"],
      ["viewer", "Noah Silva", "viewer"],
      ["outsider", "External Operator", "admin"],
    ];
    const hash = hashPassword(password);
    for (const [uid, name, role] of users)
      db.prepare(
        "INSERT INTO users(id,org_id,name,email,password_hash,role) VALUES (?,?,?,?,?,?)",
      ).run(
        uid,
        uid === "outsider" ? "other" : "northstar",
        name,
        `${uid}@maintainops.test`,
        hash,
        role,
      );
    for (const [sid, name, tz] of [
      ["cairo", "Cairo Manufacturing", "Africa/Cairo"],
      ["leeds", "Leeds Distribution", "Europe/London"],
      ["porto", "Porto Cold Storage", "Europe/Lisbon"],
      ["external", "Independent Depot", "UTC"],
    ]) {
      db.prepare("INSERT INTO sites VALUES (?,?,?,?)").run(
        sid,
        sid === "external" ? "other" : "northstar",
        name,
        tz,
      );
      db.prepare("INSERT INTO teams(id,site_id,name) VALUES (?,?,?)").run(
        `${sid}-team`,
        sid,
        "Maintenance",
      );
      for (const uid of sid === "external"
        ? ["outsider"]
        : [
            "admin",
            "manager",
            "tech2",
            ...(sid === "cairo" ? ["tech", "viewer"] : []),
          ]) {
        db.prepare("INSERT INTO user_sites VALUES (?,?)").run(uid, sid);
        db.prepare("INSERT INTO team_members VALUES (?,?)").run(
          `${sid}-team`,
          uid,
        );
      }
      for (let i = 1; i <= 3; i++)
        db.prepare("INSERT INTO locations VALUES (?,?,?)").run(
          `${sid}-loc${i}`,
          sid,
          ["Production Hall", "Utilities", "Warehouse"][i - 1],
        );
      for (let i = 1; i <= 24; i++) {
        const aid = `${sid}-a${i}`;
        db.prepare(
          "INSERT INTO assets(id,site_id,location_id,tag,name,category,serial,warranty_until) VALUES (?,?,?,?,?,?,?,?)",
        ).run(
          aid,
          sid,
          `${sid}-loc${(i % 3) + 1}`,
          `AST-${String(i).padStart(3, "0")}`,
          `${["Air compressor", "Conveyor motor", "Chiller", "Hydraulic pump"][i % 4]} ${i}`,
          ["Pneumatic", "Electrical", "Cooling", "Hydraulic"][i % 4],
          `${sid.toUpperCase()}-2025-${i}`,
          "2027-08-31",
        );
        if (sid !== "external") {
          const wid = `${sid}-w${i}`;
          db.prepare(
            "INSERT INTO work_orders(id,site_id,asset_id,title,description,priority,assignee_id,due_date,estimated_hours) VALUES (?,?,?,?,?,?,?,?,?)",
          ).run(
            wid,
            sid,
            aid,
            `${["Inspect seals", "Replace filter", "Check vibration", "Service bearing"][i % 4]} — unit ${i}`,
            "Follow isolation procedures and document the condition before returning to service.",
            i % 7 === 0 ? "critical" : i % 3 === 0 ? "high" : "normal",
            sid === "cairo" ? "tech" : "tech2",
            `2026-09-${String((i % 20) + 1).padStart(2, "0")}`,
            (i % 3) + 1,
          );
          for (const [j, label] of [
            "Isolate and verify zero energy",
            "Inspect and record condition",
            "Restore guards and test",
          ].entries())
            db.prepare(
              "INSERT INTO checklist_items(id,work_order_id,label) VALUES (?,?,?)",
            ).run(`${wid}-c${j}`, wid, label);
        }
      }
      for (let i = 1; i <= 8; i++) {
        db.prepare(
          "INSERT INTO parts(id,site_id,sku,name,on_hand,reorder_point,unit_cost) VALUES (?,?,?,?,?,?,?)",
        ).run(
          `${sid}-p${i}`,
          sid,
          `PRT-${i}`,
          [
            "Oil filter",
            "Drive belt",
            "Bearing kit",
            "Seal pack",
            "Fuse",
            "Lubricant cartridge",
            "Gasket",
            "Sensor",
          ][i - 1],
          i === 1 ? 3 : 20 + i,
          5,
          1250 * i,
        );
        db.prepare(
          "INSERT INTO stock_movements(id,part_id,quantity,reason,actor_id) VALUES (?,?,?,?,?)",
        ).run(
          `${sid}-opening${i}`,
          `${sid}-p${i}`,
          i === 1 ? 3 : 20 + i,
          "Opening stock",
          sid === "external" ? "outsider" : "admin",
        );
      }
      if (sid !== "external")
        db.prepare(
          "INSERT INTO maintenance_plans(id,site_id,asset_id,title,interval_days,next_due,active) VALUES (?,?,?,?,?,?,1)",
        ).run(
          `${sid}-pm`,
          sid,
          `${sid}-a1`,
          "Monthly compressor service",
          30,
          "2026-09-01",
        );
    }
    db.prepare(
      "INSERT INTO suppliers(id,org_id,name,email,lead_days) VALUES (?,?,?,?,?)",
    ).run(
      "supplier1",
      "northstar",
      "Precision Industrial Supply",
      "orders@precision.example",
      5,
    );
    db.prepare(
      "INSERT INTO suppliers(id,org_id,name,email,lead_days) VALUES (?,?,?,?,?)",
    ).run(
      "supplier2",
      "northstar",
      "Atlas Mechanical Parts",
      "sales@mechanical.example",
      12,
    );
    seedScenarios(db);
  })();
}
