import { useState } from "react";
import { api, useResource, type RecordData } from "../lib/api";
import {
  Form,
  Field,
  Select,
  Panel,
  State,
  Empty,
  str,
  num,
  Badge,
} from "../components/ui";
export function WorkOrders({
  siteId,
  canManage,
}: {
  siteId: string;
  canManage: boolean;
}) {
  const [q, setQ] = useState(
      new URLSearchParams(window.location.hash.split("?")[1] || "").get("q") ||
        "",
    ),
    [status, setStatus] = useState(
      new URLSearchParams(window.location.hash.split("?")[1] || "").get(
        "status",
      ) || "",
    ),
    [page, setPage] = useState(1);
  const r = useResource(
    `/sites/${siteId}/work-orders?q=${encodeURIComponent(q)}&status=${status}&page=${page}`,
  );
  const assets = useResource(`/sites/${siteId}/assets?limit=100`);
  return (
    <>
      <Panel title="Work order queue">
        <div className="toolbar">
          <label>
            Search work orders
            <input
              type="search"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
            />
          </label>
          <label>
            Status
            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All statuses</option>
              {["open", "in_progress", "blocked", "completed", "cancelled"].map(
                (s) => (
                  <option key={s} value={s}>
                    {s.replaceAll("_", " ")}
                  </option>
                ),
              )}
            </select>
          </label>
        </div>
        <State {...r}>
          {r.data && (
            <>
              <p>{r.data.total} work orders</p>
              <table>
                <thead>
                  <tr>
                    <th>Work order</th>
                    <th>Status</th>
                    <th>Priority</th>
                    <th>Assignee</th>
                    <th>Due</th>
                  </tr>
                </thead>
                <tbody>
                  {r.data.items.map((w: RecordData) => (
                    <tr key={w.id}>
                      <td>
                        <a href={`#work-order/${w.id}`}>{w.title}</a>
                        <small>{w.asset}</small>
                      </td>
                      <td>
                        <Badge value={w.status} />
                      </td>
                      <td>
                        <Badge value={w.priority} />
                      </td>
                      <td>{w.assignee || "Unassigned"}</td>
                      <td>{w.due_date}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <Empty items={r.data.items} />
              <div className="toolbar">
                <button
                  disabled={page === 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Previous
                </button>
                <span>Page {page}</span>
                <button
                  disabled={page * 12 >= r.data.total}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </button>
              </div>
            </>
          )}
        </State>
      </Panel>
      {canManage && (
        <Panel title="Create work order">
          <Form
            label="Create work order"
            onSave={async (f) => {
              const result = await api(`/sites/${siteId}/work-orders`, "POST", {
                title: str(f, "title"),
                description: str(f, "description"),
                assetId: str(f, "assetId"),
                priority: str(f, "priority"),
                dueDate: str(f, "dueDate"),
                estimatedHours: num(f, "estimatedHours"),
              });
              window.location.hash = `work-order/${result.id}`;
            }}
          >
            <Field label="Title" name="title" />
            <Select label="Asset" name="assetId">
              {assets.data?.items.map((a: RecordData) => (
                <option key={a.id} value={a.id}>
                  {a.tag} — {a.name}
                </option>
              ))}
            </Select>
            <label>
              Description
              <textarea name="description" />
            </label>
            <Select name="priority" label="Priority" value="normal">
              {["low", "normal", "high", "critical"].map((p) => (
                <option key={p}>{p}</option>
              ))}
            </Select>
            <Field label="Due date" name="dueDate" type="date" />
            <Field
              label="Estimated hours"
              name="estimatedHours"
              type="number"
              value={1}
              min="0.25"
              step="0.25"
            />
          </Form>
        </Panel>
      )}
    </>
  );
}
