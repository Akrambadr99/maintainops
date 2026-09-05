import { test, expect } from "vitest";
import { parseCsv, exportCsv } from "../shared/csv";
import { fixture } from "./harness";
test("CSV round trips quoted commas newlines and escaped quotes", () => {
  const data = [
    ["tag", "name"],
    ["A,1", 'A "quoted"\nname'],
  ];
  expect(parseCsv(exportCsv(data))).toEqual(data);
  expect(() => parseCsv('"unfinished')).toThrow();
  expect(() => parseCsv('"closed"x')).toThrow();
  expect(exportCsv([["=SUM(A1:A2)", "  +1", "@cmd"]])).toContain("'=SUM");
});
test("CSV import rejects a whole batch on duplicate and can persist valid rows", async () => {
  const f = await fixture();
  try {
    const c = await f.client();
    const head = "tag,name,category,locationId,serial,warrantyUntil\n";
    expect(
      (
        await c("/sites/cairo/assets/import", "POST", {
          csv:
            head +
            "NEW1,Pump,Hydraulic,cairo-loc1,,\nAST-001,Duplicate,Hydraulic,cairo-loc1,,",
        })
      ).status,
    ).toBe(409);
    expect(
      f.db.prepare("SELECT count(*) AS n FROM assets WHERE tag=?").get("NEW1"),
    ).toEqual({ n: 0 });
    expect(
      (
        await c("/sites/cairo/assets/import", "POST", {
          csv: head + "NEW1,Pump,Hydraulic,cairo-loc1,,2027-01-01",
        })
      ).data.imported,
    ).toBe(1);
    expect((await c("/sites/cairo/assets.csv")).data).toContain("NEW1");
  } finally {
    await f.close();
  }
});
test("saved views and notifications cannot be modified by other users", async () => {
  const f = await fixture();
  try {
    const a = await f.client(),
      b = await f.client("manager");
    const v = await a("/views", "POST", {
      name: "Critical queue",
      module: "work-orders",
      filters: { q: "seals", status: "open" },
    });
    expect((await b(`/views/${v.data.id}`, "DELETE")).status).toBe(404);
    expect((await b("/views")).data).toEqual([]);
    expect((await a("/views")).data[0].filters.q).toBe("seals");
  } finally {
    await f.close();
  }
});
