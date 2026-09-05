import { useDraft } from "../lib/useDraft";
import { ApiError, invalidateResources } from "../lib/api";
import { RecordPicker } from "../components/RecordPicker";
import { api, useResource, type RecordData } from "../lib/api";
import {
  Panel,
  State,
  Form,
  Field,
  Select,
  str,
  Empty,
  Badge,
} from "../components/ui";
export function Incidents({
  siteId,
  user,
}: {
  siteId: string;
  user: RecordData;
}) {
  const r = useResource<RecordData[]>(`/sites/${siteId}/incidents`);
  const focused = new URLSearchParams(window.location.hash.split("?")[1]).get(
    "record",
  );
  return (
    <>
      {focused && (
        <p>
          <a href="#incidents">Show all records</a>
        </p>
      )}
      <Panel title="Incident register">
        <State {...r}>
          {r.data && (
            <>
              <Empty
                items={r.data.filter(
                  (record) => !focused || record.id === focused,
                )}
              />
              {r.data
                .filter((i) => !focused || i.id === focused)
                .map((i) => (
                  <article key={i.id}>
                    <h3>
                      {i.title} <Badge value={i.status} />
                    </h3>
                    <p>
                      {i.asset} · {i.severity}
                    </p>
                    <p>
                      Reported by {i.reporter} · Current corrective owner:{" "}
                      {i.owner || "Unassigned"} · Work status: {i.work_status}
                    </p>
                    <a href={`#asset/${i.asset_id}`}>View affected asset</a>{" "}
                    <a href={`#work-order/${i.work_order_id}`}>
                      Corrective work order
                    </a>
                    <p>{i.investigation}</p>
                    {i.resolution && (
                      <p>
                        {i.resolution} · Resolved by{" "}
                        {i.resolver || "Historical record"}{" "}
                        {i.resolved_at || ""}
                      </p>
                    )}
                    <details>
                      <summary>Corrective work history</summary>
                      {i.workHistory?.map((w: RecordData) => (
                        <p key={w.id}>
                          <a href={`#work-order/${w.id}`}>{w.title}</a> ·{" "}
                          {w.status} · {w.assignee || "Unassigned"}
                        </p>
                      ))}
                    </details>
                    {i.status === "open" &&
                      ["admin", "manager"].includes(user.role) && (
                        <Investigation key={i.id} incident={i} />
                      )}
                    {i.status === "open" &&
                      i.work_status === "cancelled" &&
                      ["admin", "manager"].includes(user.role) && (
                        <Form
                          label="Create replacement corrective work"
                          onSave={(f) =>
                            api(`/incidents/${i.id}/corrective-work`, "POST", {
                              dueDate: str(f, "dueDate"),
                              version: i.version,
                            })
                          }
                        >
                          <Field
                            label="Replacement due date"
                            name="dueDate"
                            type="date"
                          />
                        </Form>
                      )}
                    {i.status === "open" &&
                      ["admin", "manager"].includes(user.role) && (
                        <Form
                          label="Resolve incident"
                          onSave={async (f) => {
                            await api(`/incidents/${i.id}/resolve`, "POST", {
                              resolution: str(f, "resolution"),
                              version: i.version,
                            });
                            r.reload();
                          }}
                        >
                          <Field label="Resolution summary" name="resolution" />
                        </Form>
                      )}
                  </article>
                ))}
            </>
          )}
        </State>
      </Panel>
      {user.role !== "viewer" && (
        <Panel title="Report an incident">
          <Form
            label="Report incident"
            onSave={async (f) => {
              await api(`/assets/${str(f, "assetId")}/incidents`, "POST", {
                title: str(f, "title"),
                severity: str(f, "severity"),
                dueDate: str(f, "dueDate"),
              });
              r.reload();
            }}
          >
            <Field label="Incident title" name="title" />
            <RecordPicker siteId={siteId} />
            <Select label="Severity" name="severity">
              <option value="minor">Minor</option>
              <option value="major">Major</option>
              <option value="critical">Critical</option>
            </Select>
            <Field
              label="Corrective work due date"
              name="dueDate"
              type="date"
            />
          </Form>
        </Panel>
      )}
    </>
  );
}

function Investigation({ incident }: { incident: RecordData }) {
  const draft = useDraft(
    { notes: incident.investigation as string },
    incident.version,
  );
  return (
    <div>
      {draft.conflict && (
        <p role="alert">
          The incident changed. Your investigation draft is preserved; load the
          latest record before retrying.
        </p>
      )}
      <Form
        label="Save investigation"
        disabled={draft.conflict}
        onSave={async () => {
          try {
            await api(`/incidents/${incident.id}`, "PATCH", {
              investigation: draft.values.notes,
              version: draft.baseVersion,
            });
            draft.accept(draft.values, draft.baseVersion + 1);
          } catch (e) {
            if (e instanceof ApiError && e.code === "STALE_VERSION")
              invalidateResources();
            throw e;
          }
        }}
      >
        <label>
          Investigation notes
          <textarea
            required
            minLength={5}
            maxLength={5000}
            value={draft.values.notes}
            onChange={(e) => draft.update(() => ({ notes: e.target.value }))}
          />
        </label>
      </Form>
      {draft.conflict && (
        <button onClick={draft.reset}>Load latest investigation</button>
      )}
    </div>
  );
}
