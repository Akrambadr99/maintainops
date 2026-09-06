import { runtimeConfig } from "./config";
import express from "express";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import { ZodError } from "zod";
import type { DB } from "./db/database";
import { Problem } from "./core";
import { registerAuth } from "./auth";
import { organizations } from "./modules/organizations";
import { assets } from "./modules/assets";
import { workOrders } from "./modules/work-orders";
import { transitions } from "./modules/transitions";
import { teamManagement } from "./modules/team-management";
import { stockControl } from "./modules/stock-control";
import { supplierManagement } from "./modules/supplier-management";
import { purchaseReturns } from "./modules/purchase-returns";
import { execution } from "./modules/execution";
import { checklists } from "./modules/checklists";
import { assignments } from "./modules/assignments";
import { parts } from "./modules/parts";
import { reservations } from "./modules/reservations";
import { materialPlanning } from "./modules/material-planning";
import { purchasing } from "./modules/purchasing";
import { approvals } from "./modules/approvals";
import { receiving } from "./modules/receiving";
import { plans } from "./modules/plans";
import { procedures } from "./modules/procedures";
import { scheduling } from "./modules/scheduling";
import { availability } from "./modules/availability";
import { inspections } from "./modules/inspections";
import { meters } from "./modules/meters";
import { meterRules } from "./modules/meter-rules";
import { incidents } from "./modules/incidents";
import { comments } from "./modules/comments";
import { activity } from "./modules/activity";
import { reports } from "./modules/reports";
import { views } from "./modules/views";
import { csv } from "./modules/csv";
import { administration } from "./modules/administration";
import { attachments } from "./modules/attachments";
export function createApp(db: DB) {
  const config = runtimeConfig();
  const app = express();
  app.set("trust proxy", config.trustProxy);
  app.disable("x-powered-by");
  app.use(helmet());
  app.use(express.json({ limit: "600kb" }));
  app.use(cookieParser());
  app.use("/api", (req, res, next) => {
    res.set("Cache-Control", "no-store");
    if (
      !["GET", "HEAD", "OPTIONS"].includes(req.method) &&
      req.get("origin") !== config.origin
    )
      return next(new Problem(403, "Untrusted request origin"));
    next();
  });
  app.get("/health", (_r, res) => {
    db.prepare("SELECT 1").get();
    res.json({ status: "ok" });
  });
  registerAuth(app, db);
  for (const register of [
    organizations,
    assets,
    workOrders,
    transitions,
    execution,
    attachments,
    supplierManagement,
    purchaseReturns,
    stockControl,
    teamManagement,
    checklists,
    assignments,
    parts,
    reservations,
    materialPlanning,
    purchasing,
    approvals,
    receiving,
    plans,
    procedures,
    scheduling,
    availability,
    inspections,
    meters,
    meterRules,
    incidents,
    comments,
    activity,
    reports,
    views,
    csv,
    administration,
  ])
    register(app, db);
  app.use("/api", (_r, _s, next) =>
    next(new Problem(404, "Endpoint not found")),
  );
  app.use(
    (
      error: any,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction,
    ) => {
      if (error instanceof ZodError)
        return res.status(400).json({
          error: error.issues
            .map((i) => `${i.path.join(".")}: ${i.message}`)
            .join("; "),
        });
      if (error instanceof Problem)
        return res.status(error.status).json({
          error: error.message,
          code: error.code,
          details: error.details,
        });
      if (error.code?.startsWith("SQLITE_CONSTRAINT"))
        return res
          .status(409)
          .json({ error: "This action conflicts with existing records" });
      if (error.type === "entity.parse.failed")
        return res.status(400).json({ error: "Invalid JSON" });
      if (error.type === "entity.too.large")
        return res.status(413).json({ error: "Request too large" });
      console.error(error);
      res.status(500).json({ error: "Unexpected server error" });
    },
  );
  return app;
}
