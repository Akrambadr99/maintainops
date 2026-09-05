import { test, expect } from "vitest";
import { fixture } from "./harness";
test("successful sign-ins do not exhaust the shared network failure allowance", async () => {
  const f = await fixture();
  try {
    for (let n = 0; n < 18; n++) {
      const c = await f.client();
      expect((await c("/logout", "POST", {})).status).toBe(200);
    }
    const login = () =>
      fetch(f.base + "/api/login", {
        method: "POST",
        headers: {
          origin: "http://localhost:5173",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          email: "admin@maintainops.test",
          password: "incorrect-password",
        }),
      });
    for (let n = 0; n < 15; n++) expect((await login()).status).toBe(401);
    expect((await login()).status).toBe(429);
  } finally {
    await f.close();
  }
});
