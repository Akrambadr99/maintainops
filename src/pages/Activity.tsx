import { api, useResource, type RecordData } from "../lib/api";
import { Panel, State, Empty, Action } from "../components/ui";
export function Activity({
  siteId,
  mode,
}: {
  siteId: string;
  mode: "notifications" | "audit";
}) {
  const r = useResource<RecordData[]>(
    mode === "notifications" ? "/notifications" : `/sites/${siteId}/audit`,
  );
  return (
    <Panel
      title={
        mode === "notifications" ? "Your notifications" : "Site audit history"
      }
    >
      <State {...r}>
        {r.data && (
          <>
            <Empty items={r.data} />
            {r.data.map((a) => (
              <article key={a.id}>
                {mode === "notifications" ? (
                  <>
                    <p>
                      <strong>{a.read_at ? "Read" : "Unread"}</strong> ·{" "}
                      {a.message}
                    </p>
                    {a.work_order_id && (
                      <a href={`#work-order/${a.work_order_id}`}>
                        Open work order
                      </a>
                    )}{" "}
                    <Action
                      run={async () => {
                        await api(`/notifications/${a.id}`, "PATCH", {
                          read: !a.read_at,
                        });
                        r.reload();
                      }}
                    >
                      {a.read_at ? "Mark unread" : "Mark read"}
                    </Action>
                  </>
                ) : (
                  <>
                    <p>
                      <strong>{a.actor}</strong> ·{" "}
                      {a.entity_type.replaceAll("_", " ")} ·{" "}
                      {a.action.replaceAll("_", " ")}
                    </p>
                    <small>Record {a.entity_id}</small>
                  </>
                )}
                <small>{a.created_at}</small>
              </article>
            ))}
          </>
        )}
      </State>
    </Panel>
  );
}
