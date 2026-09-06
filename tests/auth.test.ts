import { test, expect } from "vitest";
import { fixture } from "./harness";
test("sessions require credentials and enforce site and organization boundaries", async () => {
  const f = await fixture();
  try {
    expect((await fetch(f.base + "/api/me")).status).toBe(401);
    const viewer = await f.client("viewer");
    expect((await viewer("/sites")).data).toHaveLength(1);
    expect((await viewer("/sites/leeds/assets")).status).toBe(403);
    expect((await viewer("/sites/cairo/assets", "POST", {})).status).toBe(403);
    const admin = await f.client();
    expect((await admin("/assets/external-a1")).status).toBe(404);
    expect((await admin("/sites")).data).toHaveLength(3);
    expect(f.db.prepare("SELECT count(*) AS n FROM migrations").get()).toEqual({
      n: 21,
    });
  } finally {
    await f.close();
  }
});
test("writes reject foreign origins and logout invalidates the session", async () => {
  const f = await fixture();
  try {
    expect(
      (
        await fetch(f.base + "/api/login", {
          method: "POST",
          headers: {
            origin: "https://evil.example",
            "content-type": "application/json",
          },
          body: "{}",
        })
      ).status,
    ).toBe(403);
    const c = await f.client();
    expect((await c("/logout", "POST", {})).status).toBe(200);
    expect((await c("/me")).status).toBe(401);
  } finally {
    await f.close();
  }
});
