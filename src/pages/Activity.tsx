import { useState } from "react";
import { api, useResource, type RecordData } from "../lib/api";
import { Panel, State, Empty, Action } from "../components/ui";
function destination(type: string, id: string) {
  const record = encodeURIComponent(id);
  return (
    {
      work_order: `#work-order/${record}`,
      asset: `#asset/${record}`,
      part: `#parts?record=${record}`,
      purchase: `#purchases?record=${record}`,
      incident: `#incidents?record=${record}`,
      inspection: `#inspections?record=${record}`,
      procedure: "#plans",
      plan: "#plans",
      booking: "#schedule",
      availability: "#schedule",
      team: "#organization",
      user: "#organization",
      site: "#organization",
      location: "#organization",
      membership: "#organization",
    } as Record<string, string>
  )[type];
}
const label = (key: string) =>
  key.replaceAll("_", " ").replace(/([a-z])([A-Z])/g, "$1 $2");
function Evidence({ value }: { value: unknown }) {
  if (value === null || value === undefined) return <>None</>;
  if (typeof value === "boolean") return <>{value ? "Yes" : "No"}</>;
  if (typeof value !== "object") return <>{String(value)}</>;
  if (Array.isArray(value))
    return (
      <ul>
        {value.map((v, i) => (
          <li key={i}>
            <Evidence value={v} />
          </li>
        ))}
      </ul>
    );
  return (
    <dl>
      {Object.entries(value).map(([key, v]) => (
        <div key={key}>
          <dt>{label(key)}</dt>
          <dd>
            <Evidence value={v} />
          </dd>
        </div>
      ))}
    </dl>
  );
}
function parseDetails(details: string): unknown {
  try {
    return JSON.parse(details);
  } catch {
    return null;
  }
}
function EventEvidence({ details }: { details: string }) {
  const value = parseDetails(details);
  return value === null ? (
    <p>Historical details are unavailable.</p>
  ) : (
    <Evidence value={value} />
  );
}
export function Activity({
  siteId,
  mode,
}: {
  siteId: string;
  mode: "notifications" | "audit";
}) {
  const [filter, setFilter] = useState("");
  return (
    <Panel
      title={
        mode === "notifications" ? "Your notifications" : "Site audit history"
      }
    >
      {mode === "notifications" ? (
        <label>
          <input
            type="checkbox"
            checked={filter === "unread"}
            onChange={(e) => setFilter(e.target.checked ? "unread" : "")}
          />
          Unread notifications only
        </label>
      ) : (
        <label>
          Audit record type
          <select value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="">All records</option>
            {[
              "asset",
              "work_order",
              "part",
              "purchase",
              "inspection",
              "incident",
              "plan",
              "procedure",
              "booking",
              "availability",
              "team",
              "user",
              "membership",
              "site",
              "location",
            ].map((t) => (
              <option key={t} value={t}>
                {label(t)}
              </option>
            ))}
          </select>
        </label>
      )}
      <Timeline
        key={`${siteId}/${mode}/${filter}`}
        siteId={siteId}
        mode={mode}
        filter={filter}
      />
    </Panel>
  );
}
function Timeline({
  siteId,
  mode,
  filter,
}: {
  siteId: string;
  mode: "notifications" | "audit";
  filter: string;
}) {
  const [cursors, setCursors] = useState([""]),
    cursor = cursors.at(-1) || "",
    r = useResource<{ items: RecordData[]; nextCursor: string | null }>(
      (mode === "notifications" ? "/notifications" : `/sites/${siteId}/audit`) +
        "?" +
        new URLSearchParams({
          page: "1",
          cursor,
          ...(mode === "notifications"
            ? { unread: filter === "unread" ? "1" : "0" }
            : { type: filter }),
        }),
    );
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setCursors([""]);
          r.reload();
        }}
      >
        Refresh latest activity
      </button>
      <State {...r}>
        {r.data && (
          <>
            <Empty items={r.data.items} />
            <fieldset disabled={r.refreshing} aria-busy={r.refreshing}>
              {r.data.items.map((a) => (
                <article key={a.id}>
                  {mode === "notifications" ? (
                    <>
                      <p>
                        <strong>{a.read_at ? "Read" : "Unread"}</strong> /{" "}
                        {a.message}
                      </p>
                      {a.site_name && <p>{a.site_name}</p>}
                      {a.work_order_id && (
                        <a href={`#work-order/${a.work_order_id}`}>
                          Open work order
                        </a>
                      )}{" "}
                      <Action
                        run={() =>
                          api(`/notifications/${a.id}`, "PATCH", {
                            read: !a.read_at,
                          })
                        }
                      >
                        {a.read_at ? "Mark unread" : "Mark read"}
                      </Action>
                    </>
                  ) : (
                    <>
                      <p>
                        <strong>{a.actor}</strong> / {label(a.entity_type)} /{" "}
                        {label(a.action)}
                      </p>
                      {destination(a.entity_type, a.entity_id) && (
                        <a href={destination(a.entity_type, a.entity_id)}>
                          Open related record
                        </a>
                      )}
                      <details>
                        <summary>Recorded changes</summary>
                        <EventEvidence details={a.details} />
                      </details>
                    </>
                  )}
                  <small>{a.created_at}</small>
                </article>
              ))}
            </fieldset>
            <p role="status">
              Activity page {cursors.length} / up to 50 records per page
            </p>
            <button
              type="button"
              disabled={cursors.length === 1 || r.refreshing}
              onClick={() => setCursors((v) => v.slice(0, -1))}
            >
              Newer activity
            </button>
            <button
              type="button"
              disabled={!r.data.nextCursor || r.refreshing}
              onClick={() => setCursors((v) => [...v, r.data!.nextCursor!])}
            >
              Older activity
            </button>
          </>
        )}
      </State>
    </>
  );
}
