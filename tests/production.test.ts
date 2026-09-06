import { test, expect } from "vitest";
import { resolve } from "node:path";
import { fixture } from "./harness";
import { bootstrap } from "../server/db/bootstrap";
import { runtimeConfig } from "../server/config";
const setup = {
  organization: "Meridian Operations",
  site: "Main workshop",
  name: "Owner",
  email: "owner@maintainops.test",
  password: "Test-only-password-482",
  timezone: "Africa/Cairo",
};
test("production configuration rejects insecure or ambiguous startup values", () => {
  const env = {
    NODE_ENV: "production",
    APP_ORIGIN: "https://maintenance.example.test",
    DATABASE_PATH: resolve("data/production.sqlite"),
  };
  expect(runtimeConfig(env)).toMatchObject({
    production: true,
    port: 3100,
    trustProxy: false,
  });
  for (const patch of [
    { APP_ORIGIN: "" },
    { APP_ORIGIN: "http://localhost:3100" },
    { APP_ORIGIN: "https://maintenance.example.test/" },
    { DATABASE_PATH: "relative.sqlite" },
    { PORT: "0" },
    { PORT: "3e3" },
    { TRUST_PROXY: "true" },
  ])
    expect(() => runtimeConfig({ ...env, ...patch })).toThrow();
  expect(runtimeConfig({ ...env, TRUST_PROXY: "loopback" }).trustProxy).toBe(
    "loopback",
  );
});
test("real bootstrap creates a usable empty workspace and never replaces existing data", async () => {
  const f = await fixture(":memory:", false);
  try {
    const ids = bootstrap(f.db, setup);
    const c = await f.client("owner");
    expect((await c("/sites")).data).toEqual([
      expect.objectContaining({ id: ids.siteId, name: setup.site }),
    ]);
    expect((await c("/organization")).data.name).toBe(setup.organization);
    expect(f.db.prepare("SELECT count(*) AS n FROM assets").get()).toEqual({
      n: 0,
    });
    expect(f.db.prepare("SELECT count(*) AS n FROM work_orders").get()).toEqual(
      { n: 0 },
    );
    expect(f.db.prepare("SELECT count(*) AS n FROM users").get()).toEqual({
      n: 1,
    });
    expect(() =>
      bootstrap(f.db, { ...setup, organization: "Replacement" }),
    ).toThrow("empty database");
    expect((await c("/organization")).data.name).toBe(setup.organization);
    expect(
      (
        await c(`/sites/${ids.siteId}/locations`, "POST", {
          name: "Service bay",
        })
      ).status,
    ).toBe(200);
  } finally {
    await f.close();
  }
});
test("invalid bootstrap and late storage failures leave no partial owner or organization", async () => {
  const f = await fixture(":memory:", false);
  try {
    expect(() =>
      bootstrap(f.db, { ...setup, timezone: "Invalid/Zone" }),
    ).toThrow();
    f.db.exec(
      "CREATE TRIGGER fail_bootstrap BEFORE INSERT ON user_sites BEGIN SELECT RAISE(ABORT,'Injected failure'); END",
    );
    expect(() => bootstrap(f.db, setup)).toThrow();
    for (const table of ["organizations", "users", "sites"])
      expect(f.db.prepare(`SELECT count(*) AS n FROM ${table}`).get()).toEqual({
        n: 0,
      });
  } finally {
    await f.close();
  }
});
