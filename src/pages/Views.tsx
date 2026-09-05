import { api, useResource, type RecordData } from "../lib/api";
import {
  Panel,
  State,
  Form,
  Field,
  Select,
  Action,
  str,
  Empty,
} from "../components/ui";
export function Views() {
  const r = useResource<RecordData[]>("/views");
  return (
    <>
      <Panel title="Your saved views">
        <State {...r}>
          {r.data && (
            <>
              <Empty items={r.data} />
              {r.data.map((v) => (
                <article key={v.id}>
                  <a
                    href={`#${v.module}?q=${encodeURIComponent(v.filters.q)}&status=${v.filters.status}`}
                  >
                    {v.name}
                  </a>
                  <p>
                    {v.module} · Search: {v.filters.q || "any"} · Status:{" "}
                    {v.filters.status || "all"}
                  </p>
                  <Action
                    run={async () => {
                      await api(`/views/${v.id}`, "DELETE");
                      r.reload();
                    }}
                  >
                    Delete {v.name}
                  </Action>
                </article>
              ))}
            </>
          )}
        </State>
      </Panel>
      <Panel title="Save a filter">
        <Form
          label="Save view"
          onSave={async (f) => {
            await api("/views", "POST", {
              name: str(f, "name"),
              module: str(f, "module"),
              filters: { q: str(f, "q"), status: str(f, "status") },
            });
            r.reload();
          }}
        >
          <Field label="View name" name="name" />
          <Select label="Module" name="module">
            <option value="work-orders">Work orders</option>
            <option value="assets">Assets</option>
          </Select>
          <Field label="Search text" name="q" required={false} />
          <Select label="Work order status" name="status" required={false}>
            <option value="">All</option>
            {["open", "in_progress", "blocked", "completed", "cancelled"].map(
              (s) => (
                <option key={s} value={s}>
                  {s.replaceAll("_", " ")}
                </option>
              ),
            )}
          </Select>
        </Form>
      </Panel>
    </>
  );
}
