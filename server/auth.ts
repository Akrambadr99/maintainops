import {
  createHash,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import type { Express } from "express";
import { z } from "zod";
import type { DB } from "./db/database";
import { Problem, one, type Actor } from "./core";
export function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(password, salt, 64).toString("hex")}`;
}
function verify(password: string, hash: string) {
  const [salt, key] = hash.split(":");
  const actual = scryptSync(password, salt, 64);
  return timingSafeEqual(actual, Buffer.from(key, "hex"));
}
const digest = (token: string) =>
  createHash("sha256").update(token).digest("hex");
export function registerAuth(app: Express, db: DB) {
  const attempts = new Map<string, { count: number; until: number }>();
  app.post("/api/login", (req, res, next) => {
    try {
      const key = req.ip || "local";
      const now = Date.now();
      const limit = attempts.get(key);
      if (limit && limit.until > now && limit.count >= 15)
        throw new Problem(429, "Too many attempts. Try again in 15 minutes.");
      if (!limit || limit.until <= now)
        attempts.set(key, { count: 0, until: now + 900000 });
      const input = z
        .object({ email: z.email(), password: z.string().min(1).max(256) })
        .parse(req.body);
      const user = db
        .prepare("SELECT * FROM users WHERE email=? AND active=1")
        .get(input.email.toLowerCase()) as any;
      const fallback = "00000000000000000000000000000000:" + "00".repeat(64);
      if (!verify(input.password, user?.password_hash || fallback) || !user) {
        attempts.get(key)!.count++;
        throw new Problem(401, "Invalid email or password");
      }
      const token = randomBytes(32).toString("hex");
      db.prepare("DELETE FROM sessions WHERE expires_at<=?").run(now);
      db.prepare("INSERT INTO sessions VALUES (?,?,?)").run(
        digest(token),
        user.id,
        now + 8 * 3600000,
      );
      res.cookie("session", token, {
        httpOnly: true,
        sameSite: "strict",
        secure: process.env.NODE_ENV === "production",
        maxAge: 8 * 3600000,
        path: "/",
      });
      res.json({ ok: true });
    } catch (e) {
      next(e);
    }
  });
  app.use("/api", (req, res, next) => {
    try {
      const token = req.cookies.session;
      if (!token) throw new Problem(401, "Please sign in");
      const user = one(
        db,
        "SELECT u.id,u.org_id,u.name,u.role FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>? AND u.active=1",
        digest(token),
        Date.now(),
      ) as Actor;
      res.locals.user = user;
      next();
    } catch {
      next(new Problem(401, "Session expired. Please sign in."));
    }
  });
  app.post("/api/logout", (req, res) => {
    db.prepare("DELETE FROM sessions WHERE token_hash=?").run(
      digest(req.cookies.session),
    );
    res.clearCookie("session", { path: "/" }).json({ ok: true });
  });
  app.get("/api/me", (_req, res) => res.json(res.locals.user));
}
