import { WorkExecution } from "./WorkExecution";
import { useEffect, useState } from "react";
import { WorkMaterials } from "./WorkMaterials";
import { api, useResource, type RecordData } from "../lib/api";
import {
  Panel,
  State,
  Form,
  Field,
  Select,
  Action,
  Badge,
  str,
  num,
  Empty,
} from "../components/ui";
export function WorkDetail({
  id,
  user,
  onSite,
}: {
  id: string;
  user: RecordData;
  onSite: (siteId: string) => void;
}) {
  const r = useResource(`/work-orders/${id}`);
  const recordSite = r.data?.site_id;
  useEffect(() => {
    if (recordSite) onSite(recordSite);
  }, [recordSite, onSite]);
  return (
    <State {...r}>
      {r.data && <WorkContent w={r.data} user={user} reload={r.reload} />}
    </State>
  );
}
function WorkContent({
  w,
  user,
  reload,
}: {
  w: RecordData;
  user: RecordData;
  reload: () => void;
}) {
  const team = useResource<RecordData[]>(`/sites/${w.site_id}/team`);
  const parts = useResource<RecordData[]>(`/sites/${w.site_id}/parts`);
  const manager = ["admin", "manager"].includes(user.role);
  const writable =
    !["completed", "cancelled"].includes(w.status) &&
    (manager || (user.role === "technician" && w.assignee_id === user.id));
  const act = async (path: string, method: string, body?: unknown) => {
    await api(path, method, body);
    reload();
    parts.reload();
  };
  return (
    <>
      <Panel title={w.title}>
        <p>
          <Badge value={w.status} /> <Badge value={w.priority} /> · Due{" "}
          {w.due_date}
        </p>
        <p>{w.description}</p>
        {w.incidents?.map((i: RecordData) => (
          <p key={i.id}>
            Incident: {i.title} · {i.status}. Work completion does not resolve
            the incident. <a href="#incidents">Review incident</a>
          </p>
        ))}
        <a href={`#asset/${w.asset_id}`}>{w.asset}</a>
        <p>{w.completion_note}</p>
      </Panel>
      {!!w.inspections?.length && (
        <Panel title="Originating inspection evidence">
          {w.inspections.map((i: RecordData) => (
            <article key={i.id}>
              <p>
                {i.actor} / {i.created_at}: {i.notes}
              </p>
              {i.procedure_snapshot && (
                <>
                  <p>
                    {i.procedure_snapshot.title} / revision{" "}
                    {i.procedure_snapshot.version}
                  </p>
                  <ul>
                    {i.procedure_snapshot.checks.map(
                      (c: RecordData, n: number) => (
                        <li key={n}>
                          {c.label}: {c.passed ? "pass" : "fail"}. {c.note}
                        </li>
                      ),
                    )}
                  </ul>
                </>
              )}
            </article>
          ))}
        </Panel>
      )}
      <WorkExecution work={w} manager={manager} writable={writable} />
      <Attachments work={w} user={user} writable={writable} reload={reload} />
      <Panel title="Execution schedule">
        <Empty items={w.bookings || []} />
        {w.bookings?.map((b: RecordData) => (
          <p key={b.id}>
            {b.technician} · {new Date(b.starts_at).toLocaleString()} –{" "}
            {new Date(b.ends_at).toLocaleString()}
          </p>
        ))}
        <a href="#schedule">Manage technician schedule</a>
      </Panel>
      <Panel title="Purchasing support">
        <Empty items={w.purchases || []} />
        {w.purchases?.map((p: RecordData) => (
          <p key={p.id}>
            <a href={`#purchases?record=${p.id}`}>{p.supplier}</a> ·{" "}
            <Badge value={p.status} />
          </p>
        ))}
        <a href="#purchases">Manage site purchases</a>
      </Panel>
      <Panel title="Checklist">
        {w.procedure && (
          <p>
            Procedure snapshot: {w.procedure.title} · Revision{" "}
            {w.procedure.version}. Later procedure revisions do not alter this
            work.
          </p>
        )}
        {w.checklist.map((item: RecordData) => (
          <div className="check" key={item.id}>
            <span>
              {item.done ? "✓" : "○"} {item.label}
            </span>
            {writable && (
              <Action
                run={() =>
                  act(`/work-orders/${w.id}/checklist/${item.id}`, "PATCH", {
                    done: !item.done,
                    version: w.version,
                  })
                }
              >
                {item.done ? "Undo" : "Complete"}: {item.label}
              </Action>
            )}
          </div>
        ))}
        {manager && writable && (
          <Form
            label="Add checklist item"
            onSave={(f) =>
              act(`/work-orders/${w.id}/checklist`, "POST", {
                label: str(f, "label"),
                version: w.version,
              })
            }
          >
            <Field label="New checklist item" name="label" />
          </Form>
        )}
      </Panel>
      {writable && (
        <Panel title="Lifecycle">
          <Form
            label="Update status"
            key={w.status}
            onSave={(f) =>
              act(`/work-orders/${w.id}/transition`, "POST", {
                status: str(f, "status"),
                note: str(f, "note"),
                version: w.version,
              })
            }
          >
            <Select label="Next status" name="status">
              {(w.status === "open"
                ? ["in_progress", "cancelled"]
                : w.status === "blocked"
                  ? ["in_progress", "cancelled"]
                  : ["blocked", "completed", "cancelled"]
              ).map((s) => (
                <option key={s} value={s}>
                  {s.replaceAll("_", " ")}
                </option>
              ))}
            </Select>
            <label>
              Completion note
              <textarea name="note" maxLength={5000} />
            </label>
          </Form>
        </Panel>
      )}
      {manager && writable && (
        <Panel title="Assignment">
          <Form
            label="Assign technician"
            onSave={(f) =>
              act(`/work-orders/${w.id}/assignment`, "POST", {
                assigneeId: str(f, "assigneeId") || null,
                version: w.version,
              })
            }
          >
            <Select
              label="Technician"
              name="assigneeId"
              value={w.assignee_id || ""}
              required={false}
            >
              <option value="">Unassigned</option>
              {team.data
                ?.filter((t) => t.role !== "viewer")
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
            </Select>
          </Form>
        </Panel>
      )}
      <WorkMaterials
        work={w}
        parts={parts.data || []}
        manager={manager}
        writable={writable}
      />
      <Panel title="Reserved parts">
        <Empty items={w.reservations} />
        {w.reservations.map((rs: RecordData) => (
          <p key={rs.id}>
            {rs.name} × {rs.quantity} <Badge value={rs.status} />{" "}
            {writable && rs.status === "reserved" && (
              <Action run={() => act(`/reservations/${rs.id}`, "DELETE")}>
                Release {rs.name}
              </Action>
            )}
          </p>
        ))}
        {writable && (
          <Form
            label="Reserve parts"
            onSave={(f) =>
              act(`/work-orders/${w.id}/reservations`, "POST", {
                partId: str(f, "partId"),
                quantity: num(f, "quantity"),
              })
            }
          >
            <Select label="Part" name="partId">
              {parts.data?.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.available} available)
                </option>
              ))}
            </Select>
            <Field
              name="quantity"
              label="Quantity"
              type="number"
              min="1"
              value={1}
            />
          </Form>
        )}
      </Panel>
      <Panel title="Comments">
        <Empty items={w.comments} />
        {w.comments.map((c: RecordData) => (
          <article key={c.id}>
            <strong>{c.author}</strong>
            <small>{c.created_at}</small>
            <p>{c.body}</p>
          </article>
        ))}
        {user.role !== "viewer" && (
          <Form
            label="Post comment"
            onSave={(f) =>
              act(`/work-orders/${w.id}/comments`, "POST", {
                body: str(f, "body"),
              })
            }
          >
            <label>
              Comment
              <textarea name="body" required maxLength={5000} />
            </label>
          </Form>
        )}
      </Panel>
    </>
  );
}
function Attachments({
  work,
  user,
  writable,
  reload,
}: {
  work: RecordData;
  user: RecordData;
  writable: boolean;
  reload: () => void;
}) {
  const [message, setMessage] = useState("");
  const remove = async (attachment: RecordData) => {
    await api(`/attachments/${attachment.id}`, "DELETE");
    reload();
  };
  return (
    <Panel title="Execution attachments">
      <p>
        Attach up to 350 KB of PDF, JPEG, PNG, WebP, or text evidence. Closed
        work retains its attachments.
      </p>
      <Empty items={work.attachments || []} />
      {work.attachments?.map((attachment: RecordData) => {
        const canRemove =
          writable &&
          (["admin", "manager"].includes(user.role) ||
            attachment.uploaded_by_id === user.id);
        return (
          <p key={attachment.id}>
            <a href={`/api/attachments/${attachment.id}/download`}>
              {attachment.file_name}
            </a>{" "}
            · {attachment.mime_type} · {attachment.byte_size} bytes · uploaded
            by {attachment.uploaded_by}
            {canRemove && (
              <Action run={() => remove(attachment)}>
                Remove {attachment.file_name}
              </Action>
            )}
          </p>
        );
      })}
      {writable && (
        <Form
          label="Attach evidence"
          onSave={async (form) => {
            const file = form.get("attachment");
            if (!(file instanceof File) || !file.size)
              throw new Error("Choose a file to attach");
            if (file.size > 350000)
              throw new Error("Attachments must be 350 KB or smaller");
            const contentBase64 = await new Promise<string>(
              (resolve, reject) => {
                const reader = new FileReader();
                reader.onerror = () =>
                  reject(new Error("Could not read the selected file"));
                reader.onload = () =>
                  resolve(String(reader.result).split(",")[1] || "");
                reader.readAsDataURL(file);
              },
            );
            await api(`/work-orders/${work.id}/attachments`, "POST", {
              fileName: file.name,
              mimeType: file.type || "text/plain",
              contentBase64,
            });
            setMessage("Attachment added");
            reload();
          }}
        >
          <label>
            Attachment
            <input
              name="attachment"
              type="file"
              accept="application/pdf,image/jpeg,image/png,image/webp,text/plain"
              required
            />
          </label>
        </Form>
      )}
      {message && <p role="status">{message}</p>}
    </Panel>
  );
}
