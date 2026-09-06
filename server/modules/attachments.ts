import { createHash } from "node:crypto";
import type { Express } from "express";
import { z } from "zod";
import type { DB } from "../db/database";
import {
  audit,
  editable,
  endpoint,
  id,
  one,
  permit,
  site,
  Problem,
} from "../core";

const allowedTypes = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "text/plain",
]);
const fileName = z
  .string()
  .trim()
  .min(1)
  .max(160)
  .refine(
    (value) => !/[\\/\0]/.test(value),
    "Use a file name without path characters",
  );
const upload = z.object({
  fileName,
  mimeType: z.string().max(100),
  contentBase64: z.string().min(4).max(466668),
});

export function attachments(app: Express, db: DB) {
  app.post(
    "/api/work-orders/:id/attachments",
    endpoint(db, (c, r) => {
      const b = upload.parse(r.body);
      if (!allowedTypes.has(b.mimeType))
        throw new Problem(
          400,
          "Use a PDF, JPEG, PNG, WebP, or text attachment",
        );
      const content = Buffer.from(b.contentBase64, "base64");
      if (!content.length || content.length > 350000)
        throw new Problem(400, "Attachments must be between 1 byte and 350 KB");
      if (content.toString("base64") !== b.contentBase64.replace(/\s/g, ""))
        throw new Problem(400, "Attachment content is not valid Base64");
      return db.transaction(() => {
        const work = one(
          db,
          "SELECT * FROM work_orders WHERE id=?",
          r.params.id,
        );
        editable(c, work);
        const attachmentId = id();
        db.prepare(
          "INSERT INTO work_attachments(id,work_order_id,uploaded_by,file_name,mime_type,byte_size,sha256,content) VALUES (?,?,?,?,?,?,?,?)",
        ).run(
          attachmentId,
          work.id,
          c.user.id,
          b.fileName,
          b.mimeType,
          content.length,
          createHash("sha256").update(content).digest("hex"),
          content,
        );
        audit(c, work.site_id, "work_order", work.id, "attachment_added", {
          attachmentId,
          fileName: b.fileName,
          mimeType: b.mimeType,
          byteSize: content.length,
        });
        return { id: attachmentId };
      })();
    }),
  );
  app.get(
    "/api/attachments/:id/download",
    endpoint(db, (c, r, res) => {
      const attachment = one(
        db,
        "SELECT a.*,w.site_id FROM work_attachments a JOIN work_orders w ON w.id=a.work_order_id WHERE a.id=?",
        r.params.id,
      );
      site(c, attachment.site_id);
      res.type(attachment.mime_type);
      res.set(
        "Content-Disposition",
        `attachment; filename="${attachment.file_name.replace(/"/g, "")}"`,
      );
      res.set("X-Content-Type-Options", "nosniff");
      res.send(attachment.content);
    }),
  );
  app.delete(
    "/api/attachments/:id",
    endpoint(db, (c, r) =>
      db.transaction(() => {
        const attachment = one(
          db,
          "SELECT a.*,w.site_id,w.status,w.assignee_id FROM work_attachments a JOIN work_orders w ON w.id=a.work_order_id WHERE a.id=?",
          r.params.id,
        );
        site(c, attachment.site_id);
        if (["completed", "cancelled"].includes(attachment.status))
          throw new Problem(409, "Attachments are retained after work closes");
        if (
          !["admin", "manager"].includes(c.user.role) &&
          attachment.uploaded_by !== c.user.id
        )
          throw new Problem(
            403,
            "Only the uploader or a manager can remove this attachment",
          );
        permit(c, ["admin", "manager", "technician"]);
        if (
          c.user.role === "technician" &&
          attachment.assignee_id !== c.user.id
        )
          throw new Problem(
            403,
            "Only the assigned technician can update this work order",
          );
        db.prepare("DELETE FROM work_attachments WHERE id=?").run(
          attachment.id,
        );
        audit(
          c,
          attachment.site_id,
          "work_order",
          attachment.work_order_id,
          "attachment_removed",
          {
            attachmentId: attachment.id,
            fileName: attachment.file_name,
          },
        );
        return { ok: true };
      })(),
    ),
  );
}
