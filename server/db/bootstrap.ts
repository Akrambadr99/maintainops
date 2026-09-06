import { z } from "zod";
import { randomUUID } from "node:crypto";
import { hashPassword } from "../auth";
import type { DB } from "./database";
const name = z.string().trim().min(2).max(100);
const input = z
  .object({
    organization: name,
    site: name,
    name,
    email: z.email().transform((v) => v.toLowerCase()),
    password: z.string().min(12).max(128),
    timezone: z.string().refine((v) => {
      try {
        new Intl.DateTimeFormat("en", { timeZone: v });
        return true;
      } catch {
        return false;
      }
    }, "Invalid timezone"),
  })
  .strict();
export function bootstrap(db: DB, raw: unknown) {
  const b = input.parse(raw);
  return db
    .transaction(() => {
      if (
        db.prepare("SELECT 1 FROM organizations LIMIT 1").get() ||
        db.prepare("SELECT 1 FROM users LIMIT 1").get()
      )
        throw new Error(
          "Bootstrap requires an empty database; existing records are preserved",
        );
      const orgId = randomUUID(),
        siteId = randomUUID(),
        userId = randomUUID();
      db.prepare("INSERT INTO organizations(id,name) VALUES (?,?)").run(
        orgId,
        b.organization,
      );
      db.prepare(
        "INSERT INTO sites(id,org_id,name,timezone) VALUES (?,?,?,?)",
      ).run(siteId, orgId, b.site, b.timezone);
      db.prepare(
        "INSERT INTO users(id,org_id,name,email,password_hash,role) VALUES (?,?,?,?,?,'admin')",
      ).run(userId, orgId, b.name, b.email, hashPassword(b.password));
      db.prepare("INSERT INTO user_sites(user_id,site_id) VALUES (?,?)").run(
        userId,
        siteId,
      );
      return { orgId, siteId, userId };
    })
    .immediate();
}
