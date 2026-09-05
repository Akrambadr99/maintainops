import { z } from "zod";
import { text, positive } from "../../shared/validation";
import { one, id, Problem, type Context } from "../core";

export const purchaseInput = z
  .object({
    supplierId: text,
    workOrderId: text.nullable().default(null),
    lines: z
      .array(
        z.object({
          partId: text,
          quantity: positive,
          unitCost: z.number().int().min(0).max(100000000),
        }),
      )
      .min(1)
      .max(100),
  })
  .refine(
    (b) => new Set(b.lines.map((l) => l.partId)).size === b.lines.length,
    "Use one line per part",
  );

// Called only within the caller's transaction; a failed line never leaves a partial draft.
export function writePurchaseLines(
  c: Context,
  siteId: string,
  requestId: string,
  b: z.infer<typeof purchaseInput>,
) {
  const supplier = one(
    c.db,
    "SELECT id,active FROM suppliers WHERE id=? AND org_id=?",
    b.supplierId,
    c.user.org_id,
  );
  if (!supplier.active)
    throw new Problem(
      409,
      "Choose an active supplier for new purchasing needs",
    );
  if (b.workOrderId) {
    const w = one(
      c.db,
      "SELECT status FROM work_orders WHERE id=? AND site_id=?",
      b.workOrderId,
      siteId,
    );
    if (["completed", "cancelled"].includes(w.status))
      throw new Problem(409, "Choose open work for a new purchasing need");
  }
  for (const [position, l] of b.lines.entries()) {
    one(
      c.db,
      "SELECT id FROM parts WHERE id=? AND site_id=?",
      l.partId,
      siteId,
    );
    c.db
      .prepare(
        "INSERT INTO purchase_lines(id,request_id,part_id,quantity,unit_cost,position) VALUES (?,?,?,?,?,?)",
      )
      .run(id(), requestId, l.partId, l.quantity, l.unitCost, position);
  }
}
