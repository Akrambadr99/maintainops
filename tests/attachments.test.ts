import { expect, test } from "vitest";
import { fixture } from "./harness";

const note = Buffer.from("Torque setting confirmed at 38 Nm.\n").toString(
  "base64",
);

test("assigned technicians retain bounded work evidence through completion", async () => {
  const f = await fixture();
  try {
    const technician = await f.client("tech");
    const uploaded = await technician(
      "/work-orders/cairo-w1/attachments",
      "POST",
      {
        fileName: "torque-record.txt",
        mimeType: "text/plain",
        contentBase64: note,
      },
    );
    expect(uploaded.status).toBe(200);
    const work = await technician("/work-orders/cairo-w1");
    expect(work.data.attachments).toMatchObject([
      {
        id: uploaded.data.id,
        file_name: "torque-record.txt",
        mime_type: "text/plain",
        byte_size: Buffer.from("Torque setting confirmed at 38 Nm.\n").length,
        uploaded_by_id: "tech",
      },
    ]);
    expect(JSON.stringify(work.data.attachments)).not.toContain(
      "Torque setting",
    );
    expect(
      f.db
        .prepare("SELECT sha256,content FROM work_attachments WHERE id=?")
        .get(uploaded.data.id),
    ).toMatchObject({
      content: Buffer.from("Torque setting confirmed at 38 Nm.\n"),
    });
    const audit = f.db
      .prepare(
        "SELECT action,details FROM audit_events WHERE entity_id=? ORDER BY created_at DESC,id DESC LIMIT 1",
      )
      .get("cairo-w1") as any;
    expect(audit.action).toBe("attachment_added");
    expect(JSON.parse(audit.details)).toMatchObject({
      fileName: "torque-record.txt",
    });
  } finally {
    await f.close();
  }
});

test("attachment permissions, content validation, and closed-record retention are enforced", async () => {
  const f = await fixture();
  try {
    const admin = await f.client();
    const otherTech = await f.client("tech2");
    const viewer = await f.client("viewer");
    expect(
      (
        await viewer("/work-orders/cairo-w1/attachments", "POST", {
          fileName: "evidence.txt",
          mimeType: "text/plain",
          contentBase64: note,
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await otherTech("/work-orders/cairo-w1/attachments", "POST", {
          fileName: "evidence.txt",
          mimeType: "text/plain",
          contentBase64: note,
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await admin("/work-orders/cairo-w1/attachments", "POST", {
          fileName: "../../unsafe.txt",
          mimeType: "text/plain",
          contentBase64: note,
        })
      ).status,
    ).toBe(400);
    const uploaded = await admin("/work-orders/cairo-w1/attachments", "POST", {
      fileName: "photo.png",
      mimeType: "image/png",
      contentBase64: Buffer.from([137, 80, 78, 71]).toString("base64"),
    });
    expect(uploaded.status).toBe(200);
    expect(
      (await otherTech(`/attachments/${uploaded.data.id}`, "DELETE")).status,
    ).toBe(403);
    let work = (await admin("/work-orders/cairo-w1")).data;
    for (const item of work.checklist) {
      expect(
        (
          await admin(`/work-orders/cairo-w1/checklist/${item.id}`, "PATCH", {
            done: true,
            version: work.version,
          })
        ).status,
      ).toBe(200);
      work = (await admin("/work-orders/cairo-w1")).data;
    }
    expect(
      (
        await admin("/work-orders/cairo-w1/transition", "POST", {
          status: "in_progress",
          version: work.version,
        })
      ).status,
    ).toBe(200);
    work = (await admin("/work-orders/cairo-w1")).data;
    expect(
      (
        await admin("/work-orders/cairo-w1/transition", "POST", {
          status: "completed",
          version: work.version,
          note: "Evidence retained with completed maintenance work.",
        })
      ).status,
    ).toBe(200);
    expect(
      (await admin(`/attachments/${uploaded.data.id}`, "DELETE")).status,
    ).toBe(409);
    expect(
      (await viewer("/work-orders/cairo-w1")).data.attachments,
    ).toHaveLength(1);
  } finally {
    await f.close();
  }
});
