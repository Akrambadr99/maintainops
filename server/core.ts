import { randomUUID } from "node:crypto";
import type { DB } from "./db/database";
import type { Request, Response, NextFunction } from "express";
export type Row = Record<string, any>;
export type Actor = {
  id: string;
  org_id: string;
  role: "admin" | "manager" | "technician" | "viewer";
  name: string;
};
export type Context = { db: DB; user: Actor };
export class Problem extends Error {
  constructor(
    public status: number,
    message: string,
    public code = "REQUEST_FAILED",
    public details: Record<string, unknown> = {},
  ) {
    super(message);
  }
}
export const id = () => randomUUID();
export function one(db: DB, sql: string, ...args: any[]): Row {
  const row = db.prepare(sql).get(...args) as Row | undefined;
  if (!row) throw new Problem(404, "Record not found");
  return row;
}
export function rows(db: DB, sql: string, ...args: any[]): Row[] {
  return db.prepare(sql).all(...args) as Row[];
}
export function site(c: Context, siteId: string) {
  const s = one(
    c.db,
    "SELECT * FROM sites WHERE id=? AND org_id=?",
    siteId,
    c.user.org_id,
  );
  if (
    c.user.role !== "admin" &&
    !c.db
      .prepare("SELECT 1 FROM user_sites WHERE user_id=? AND site_id=?")
      .get(c.user.id, siteId)
  )
    throw new Problem(403, "This site is outside your access");
  return s;
}
export function permit(c: Context, roles: Actor["role"][]) {
  if (!roles.includes(c.user.role))
    throw new Problem(403, "Your role cannot perform this action");
}
export function editable(c: Context, order: Row) {
  site(c, order.site_id);
  permit(c, ["admin", "manager", "technician"]);
  if (c.user.role === "technician" && order.assignee_id !== c.user.id)
    throw new Problem(
      403,
      "Only the assigned technician can update this work order",
    );
  if (["completed", "cancelled"].includes(order.status))
    throw new Problem(409, "This work order is closed");
}
export function version(row: Row, expected: number) {
  if (row.version !== expected)
    throw new Problem(
      409,
      "This record changed. Refresh and try again.",
      "STALE_VERSION",
      { currentVersion: row.version },
    );
}
export function audit(
  c: Context,
  siteId: string,
  type: string,
  entityId: string,
  action: string,
  details: object = {},
) {
  c.db
    .prepare(
      "INSERT INTO audit_events(id,site_id,actor_id,entity_type,entity_id,action,details) VALUES (?,?,?,?,?,?,?)",
    )
    .run(
      id(),
      siteId,
      c.user.id,
      type,
      entityId,
      action,
      JSON.stringify(details),
    );
}
export type Handler = (c: Context, req: Request, res: Response) => unknown;
export const endpoint =
  (db: DB, fn: Handler) =>
  (req: Request, res: Response, next: NextFunction) => {
    try {
      const value = fn({ db, user: res.locals.user }, req, res);
      if (!res.headersSent) res.json(value ?? { ok: true });
    } catch (e) {
      next(e);
    }
  };
