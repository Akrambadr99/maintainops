import { z } from "zod";
export const text = z.string().trim().min(1).max(200);
export const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(
    (v) =>
      !Number.isNaN(Date.parse(v)) &&
      new Date(v).toISOString().slice(0, 10) === v,
    "Use a valid calendar date",
  );
export const priority = z.enum(["low", "normal", "high", "critical"]);
export const positive = z.number().int().min(1).max(1000000);
export const revision = z.number().int().positive();
export const assetInput = z.object({
  name: text,
  tag: text,
  locationId: text,
  category: text,
  serial: z.string().max(100).default(""),
  warrantyUntil: date.nullable().default(null),
  parentAssetId: z
    .string()
    .trim()
    .max(200)
    .transform((value) => value || null)
    .nullable()
    .default(null),
});
export const orderInput = z.object({
  assetId: text,
  title: text,
  description: z.string().max(5000).default(""),
  priority: priority.default("normal"),
  dueDate: date,
  estimatedHours: z.number().min(0.25).max(1000).default(1),
});
export function pageQuery(q: Record<string, unknown>) {
  return z
    .object({
      q: z.string().max(100).default(""),
      page: z.coerce.number().int().min(1).default(1),
      limit: z.coerce.number().int().min(1).max(100).default(12),
    })
    .parse(q);
}
