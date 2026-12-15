import { useState } from "react";
import { PurchaseEditor } from "./PurchaseEditor";
import { api, useResource, type RecordData } from "../lib/api";
import {
  Panel,
  State,
  Form,
  Field,
  Select,
  str,
  num,
  Badge,
  Empty,
} from "../components/ui";
export function Purchasing({
  siteId,
  user,
}: {
  siteId: string;
  user: RecordData;
}) {
  const r = useResource<RecordData[]>(`/sites/${siteId}/purchases`),
    parts = useResource<RecordData[]>(`/sites/${siteId}/parts`);
  const [editing, setEditing] = useState<string | null>(null);
  const canManage = ["admin", "manager"].includes(user.role);
  const focused = new URLSearchParams(window.location.hash.split("?")[1]).get(
    "record",
  );
  return (
    <>
      {focused && (
        <p>
          <a href="#purchases">Show all records</a>
        </p>
      )}
      <Panel title="Purchase requests">
        <State {...r}>
          {r.data && (
            <>
              <Empty
                items={r.data.filter(
                  (record) => !focused || record.id === focused,
                )}
              />
              <fieldset disabled={r.refreshing} aria-busy={r.refreshing}>
                {r.data
                  .filter((p) => !focused || p.id === focused)
                  .map((p) => (
                    <article key={p.id} id={`purchase-${p.id}`}>
                      <h3>
                        {p.supplier} <Badge value={p.status} />
                      </h3>
                      <p>Requested by {p.requester}</p>
                      {p.work_order_id && (
                        <p>
                          Supports{" "}
                          <a href={`#work-order/${p.work_order_id}`}>
                            {p.work_title}
                          </a>{" "}
                          · {p.work_status}
                        </p>
                      )}
                      {canManage &&
                        p.status === "draft" &&
                        (editing === p.id ? (
                          <PurchaseEditor
                            key={p.id}
                            siteId={siteId}
                            purchase={p}
                            onSaved={() => {
                              setEditing(null);
                              r.reload();
                            }}
                            onCancel={() => setEditing(null)}
                          />
                        ) : (
                          <button
                            type="button"
                            onClick={() => setEditing(p.id)}
                          >
                            Edit purchase draft
                          </button>
                        ))}
                      <p>
                        Receipts increase available stock; they do not reserve
                        materials for work.
                      </p>
                      <table>
                        <thead>
                          <tr>
                            <th>Part</th>
                            <th>Ordered</th>
                            <th>Net received</th>
                            <th>Unit cost</th>
                          </tr>
                        </thead>
                        <tbody>
                          {p.lines.map((l: RecordData) => (
                            <tr key={l.id}>
                              <td>{l.part}</td>
                              <td>{l.quantity}</td>
                              <td>{l.received}</td>
                              <td>{(l.unit_cost / 100).toFixed(2)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      <details>
                        <summary>Receipt and return history</summary>
                        {p.receipts?.map((e: RecordData) => (
                          <p key={e.id}>
                            {e.created_at} / {e.actor}: received {e.quantity}{" "}
                            {e.part}
                          </p>
                        ))}
                        {p.returns?.map((e: RecordData) => (
                          <p key={e.id}>
                            {e.created_at} / {e.actor}: returned {e.quantity}{" "}
                            {e.part} for replacement. {e.reason}
                          </p>
                        ))}
                      </details>
                      {canManage &&
                        ["approved", "received"].includes(p.status) &&
                        p.lines.some((l: RecordData) => l.received > 0) && (
                          <Form
                            key={`return/${p.version}`}
                            label="Return for replacement"
                            onSave={(f) =>
                              api(`/purchases/${p.id}/return`, "POST", {
                                lineId: str(f, "lineId"),
                                quantity: num(f, "quantity"),
                                reason: str(f, "reason"),
                                version: p.version,
                              })
                            }
                          >
                            <p>
                              Net received excludes returns. Returning stock
                              reopens this approved order for replacement,
                              without changing the ordered quantity. Reserved
                              stock must be released first. Refunds are not
                              recorded.
                            </p>
                            <Select label="Return line" name="lineId">
                              {p.lines
                                .filter((l: RecordData) => l.received > 0)
                                .map((l: RecordData) => (
                                  <option key={l.id} value={l.id}>
                                    {l.part} ({l.received} retained)
                                  </option>
                                ))}
                            </Select>
                            <Field
                              label="Return quantity"
                              name="quantity"
                              type="number"
                              min="1"
                              value={1}
                            />
                            <Field label="Return reason" name="reason" />
                          </Form>
                        )}
                      {p.approvals.map((a: RecordData) => (
                        <p key={a.id}>
                          {a.actor}: {a.decision} — {a.note}
                        </p>
                      ))}
                      {canManage &&
                        (p.status === "draft" ||
                          (p.status === "submitted" &&
                            p.requested_by !== user.id)) && (
                          <Form
                            key={p.version}
                            disabled={editing === p.id}
                            label={
                              p.status === "draft"
                                ? "Submit for approval"
                                : "Record decision"
                            }
                            onSave={async (f) => {
                              await api(`/purchases/${p.id}/decision`, "POST", {
                                decision:
                                  p.status === "draft"
                                    ? "submitted"
                                    : str(f, "decision"),
                                version: p.version,
                                note: str(f, "note"),
                              });
                              r.reload();
                            }}
                          >
                            {p.status === "submitted" && (
                              <Select label="Decision" name="decision">
                                <option value="approved">Approve</option>
                                <option value="rejected">Reject</option>
                              </Select>
                            )}
                            {editing === p.id && (
                              <p>
                                Save or cancel draft changes before submitting.
                              </p>
                            )}
                            <Field label="Decision note" name="note" />
                          </Form>
                        )}
                      {p.status === "submitted" &&
                        p.requested_by === user.id && (
                          <p>A different manager must review this request.</p>
                        )}
                      {canManage && p.status === "approved" && (
                        <Form
                          key={p.version}
                          label="Receive stock"
                          onSave={async (f) => {
                            await api(`/purchases/${p.id}/receive`, "POST", {
                              lineId: str(f, "lineId"),
                              quantity: num(f, "quantity"),
                              version: p.version,
                            });
                            r.reload();
                            parts.reload();
                          }}
                        >
                          <Select label="Purchase line" name="lineId">
                            {p.lines
                              .filter(
                                (l: RecordData) => l.received < l.quantity,
                              )
                              .map((l: RecordData) => (
                                <option key={l.id} value={l.id}>
                                  {l.part} ({l.quantity - l.received}{" "}
                                  outstanding)
                                </option>
                              ))}
                          </Select>
                          <Field
                            label="Receipt quantity"
                            name="quantity"
                            type="number"
                            min="1"
                            value={1}
                          />
                        </Form>
                      )}
                    </article>
                  ))}
              </fieldset>
            </>
          )}
        </State>
      </Panel>
      {canManage && (
        <Panel title="Request parts">
          <PurchaseEditor key={siteId} siteId={siteId} onSaved={r.reload} />
        </Panel>
      )}
    </>
  );
}
