import { api, useResource, type RecordData } from "../lib/api";
import { Panel, State, Form, Field, str, num, Empty } from "../components/ui";
export function Suppliers({ canManage }: { canManage: boolean }) {
  const r = useResource<RecordData[]>("/suppliers");
  return (
    <>
      <Panel title="Supplier directory">
        <State {...r}>
          {r.data && (
            <>
              <Empty items={r.data} />
              {r.data.map((s) => (
                <article key={s.id}>
                  <h3>{s.name}</h3>
                  <p>
                    {s.email} · Standard lead time: {s.lead_days} days
                  </p>
                </article>
              ))}
            </>
          )}
        </State>
      </Panel>
      {canManage && (
        <Panel title="Add supplier">
          <Form
            label="Create supplier"
            onSave={async (f) => {
              await api("/suppliers", "POST", {
                name: str(f, "name"),
                email: str(f, "email"),
                leadDays: num(f, "leadDays"),
              });
              r.reload();
            }}
          >
            <Field label="Supplier name" name="name" />
            <Field label="Order email" name="email" type="email" />
            <Field
              label="Lead time in days"
              name="leadDays"
              type="number"
              min="0"
              value={5}
            />
          </Form>
        </Panel>
      )}
    </>
  );
}
