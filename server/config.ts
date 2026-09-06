import { isAbsolute } from "node:path";
export function runtimeConfig(env: NodeJS.ProcessEnv = process.env) {
  const production = env.NODE_ENV === "production";
  const rawPort = env.PORT || "3100";
  if (!/^\d+$/.test(rawPort) || Number(rawPort) < 1 || Number(rawPort) > 65535)
    throw new Error("PORT must be an integer from 1 to 65535");
  const origin = env.APP_ORIGIN || (production ? "" : "http://localhost:5173");
  let parsed: URL;
  try {
    parsed = new URL(origin);
  } catch {
    throw new Error("APP_ORIGIN must be an explicit HTTP(S) origin");
  }
  if (
    !["http:", "https:"].includes(parsed.protocol) ||
    parsed.origin !== origin ||
    parsed.username ||
    parsed.password
  )
    throw new Error(
      "APP_ORIGIN must contain only a scheme, host and optional port, without a trailing slash",
    );
  if (production && parsed.protocol !== "https:")
    throw new Error("Production APP_ORIGIN must use HTTPS");
  if (production && (!env.DATABASE_PATH || !isAbsolute(env.DATABASE_PATH)))
    throw new Error(
      "Production DATABASE_PATH must be an absolute persistent file path",
    );
  const trustProxy = env.TRUST_PROXY || "none";
  if (!["none", "loopback"].includes(trustProxy))
    throw new Error("TRUST_PROXY must be none or loopback");
  return {
    production,
    origin,
    port: Number(rawPort),
    trustProxy: trustProxy === "loopback" ? "loopback" : (false as const),
  };
}
