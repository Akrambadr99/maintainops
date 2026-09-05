import "./env";
import { resolve } from "node:path";
import express from "express";
import { openDatabase, migrate } from "./db/database";
import { createApp } from "./app";
const db = openDatabase();
migrate(db);
const app = createApp(db);
app.use(express.static(resolve("dist")));
app.get("/{*path}", (_req, res) => res.sendFile(resolve("dist/index.html")));
const server = app.listen(Number(process.env.PORT || 3100), "127.0.0.1", () =>
  console.log("MaintainOps API listening"),
);
for (const signal of ["SIGTERM", "SIGINT"] as const)
  process.on(signal, () =>
    server.close(() => {
      db.close();
      process.exit(0);
    }),
  );
