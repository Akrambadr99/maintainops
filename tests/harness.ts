import { openDatabase, migrate } from "../server/db/database";
import { seed } from "../server/db/seed";
import { createApp } from "../server/app";
export async function fixture(path = ":memory:", initialize = true) {
  const db = openDatabase(path);
  migrate(db);
  migrate(db);
  if (initialize) seed(db, "Test-only-password-482");
  const server = createApp(db).listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const address = server.address() as { port: number };
  const base = `http://127.0.0.1:${address.port}`;
  async function client(user = "admin") {
    const login = await fetch(base + "/api/login", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://localhost:5173",
      },
      body: JSON.stringify({
        email: `${user}@maintainops.test`,
        password: "Test-only-password-482",
      }),
    });
    if (login.status !== 200) throw new Error(await login.text());
    const cookie = login.headers.get("set-cookie")!.split(";")[0];
    return async (path: string, method = "GET", body?: unknown) => {
      const response = await fetch(base + "/api" + path, {
        method,
        headers: {
          cookie,
          origin: "http://localhost:5173",
          "content-type": "application/json",
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const data = response.headers
        .get("content-type")
        ?.includes("application/json")
        ? await response.json()
        : await response.text();
      return { status: response.status, data };
    };
  }
  return {
    db,
    base,
    client,
    close: async () => {
      await new Promise<void>((resolve, reject) =>
        server.close((e) => (e ? reject(e) : resolve())),
      );
      db.close();
    },
  };
}
