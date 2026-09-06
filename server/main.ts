import "./env";
import { resolve } from "node:path";
import { existsSync } from "node:fs";
import express from "express";
import { openDatabase, migrate } from "./db/database";
import { createApp } from "./app";
import { runtimeConfig } from "./config";
const config = runtimeConfig();
if (config.production && !existsSync(resolve("dist/index.html")))
  throw new Error(
    "Production frontend is missing. Run npm run build before starting the server.",
  );
const db = openDatabase();
migrate(db);
const app = createApp(db);
app.use(
  express.static(resolve("dist"), {
    index: false,
    setHeaders: (res, path) => {
      res.setHeader(
        "Cache-Control",
        path.includes(
          `${process.platform === "win32" ? "\\" : "/"}assets${process.platform === "win32" ? "\\" : "/"}`,
        )
          ? "public, max-age=31536000, immutable"
          : "no-cache",
      );
    },
  }),
);
app.get("/{*path}", (req, res) => {
  if (req.path !== "/") return res.status(404).type("text").send("Not found");
  res.set("Cache-Control", "no-cache").sendFile(resolve("dist/index.html"));
});
const server = app.listen(config.port, "127.0.0.1", () =>
  console.log("MaintainOps API listening"),
);
let stopping = false;
for (const signal of ["SIGTERM", "SIGINT"] as const)
  process.on(signal, () => {
    if (stopping) return;
    stopping = true;
    const deadline = setTimeout(() => server.closeAllConnections(), 10000);
    deadline.unref();
    server.close(() => {
      clearTimeout(deadline);
      db.close();
    });
  });
