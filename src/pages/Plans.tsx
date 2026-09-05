import { api, useResource, type RecordData } from "../lib/api";
import {
  Panel,
  State,
  Form,
  Field,
  Select,
  Action,
  str,
  num,
  Empty,
} from "../components/ui";
export function Plans({
  siteId,
  canManage,
}: {
  siteId: string;
  canManage: boolean;
}) {
  const r = useResource<RecordData[]>(`/sites/${siteId}/plans`),
    assets = useResource(`/sites/${siteId}/assets?limit=100`);
  return (
    <>
      <Panel title="Preventive maintenance">
        <State {...r}>
          {r.data && (
            <>
              <Empty items={r.data} />
              {r.data.map((p) => (
                <article key={p.id}>
                  <h3>{p.title}</h3>
                  <p>
                    {p.asset} · Every {p.interval_days} days · Next due{" "}
                    {p.next_due} · {p.active ? "Active" : "Paused"}
                  </p>
                  {canManage && (
                    <>
                      <Action
                        run={async () => {
                          await api(`/plans/${p.id}`, "PATCH", {
                            active: !p.active,
                          });
                          r.reload();
                        }}
                      >
                        {p.active ? "Pause" : "Resume"} plan
                      </Action>
                      {!!p.active && (
                        <Form
                          label="Generate due work"
                          onSave={async (f) => {
                            await api(`/plans/${p.id}/generate`, "POST", {
                              through: str(f, "through"),
                            });
                            r.reload();
                          }}
                        >
                          <Field
                            label="Generate through date"
                            name="through"
                            type="date"
                            value={p.next_due}
                          />
                        </Form>
                      )}
                    </>
                  )}
                </article>
              ))}
            </>
          )}
        </State>
      </Panel>
      {canManage && (
        <Panel title="Create recurring plan">
          <Form
            label="Create plan"
            onSave={async (f) => {
              await api(`/sites/${siteId}/plans`, "POST", {
                title: str(f, "title"),
                assetId: str(f, "assetId"),
                intervalDays: num(f, "intervalDays"),
                nextDue: str(f, "nextDue"),
              });
              r.reload();
            }}
          >
            <Field label="Plan title" name="title" />
            <Select label="Asset" name="assetId">
              {assets.data?.items.map((a: RecordData) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </Select>
            <Field
              label="Interval in days"
              name="intervalDays"
              type="number"
              min="1"
              value={30}
            />
            <Field label="First due date" name="nextDue" type="date" />
          </Form>
        </Panel>
      )}
    </>
  );
}
