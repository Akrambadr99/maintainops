import { api, useResource, type RecordData } from "../lib/api";
import { RecordPicker } from "../components/RecordPicker";
import {
  Panel,
  State,
  Form,
  Field,
  Action,
  str,
  num,
  Empty,
} from "../components/ui";
export function MeterRules({
  siteId,
  canManage,
}: {
  siteId: string;
  canManage: boolean;
}) {
  const r = useResource<RecordData[]>(`/sites/${siteId}/meter-rules`);
  return (
    <Panel title="Meter follow-up rules">
      <p>
        A rule creates at most one work order on the first new reading at or
        above its threshold. Due dates use the processing day in UTC plus the
        configured lead days. Historical readings are retained; rules are not
        run retrospectively at configuration time. Re-enabling a rule never
        duplicates its existing work. Configure a new rule for a later
        maintenance threshold.
      </p>
      <State {...r}>
        {r.data && (
          <>
            <Empty items={r.data} />
            {r.data.map((m) => (
              <article key={m.id}>
                <h3>{m.title}</h3>
                <p>
                  <a href={`#asset/${m.asset_id}`}>{m.asset}</a> · {m.threshold}{" "}
                  operating hours · {m.active ? "Enabled" : "Disabled"}
                </p>
                {m.work_order_id ? (
                  <p>
                    <a href={`#work-order/${m.work_order_id}`}>
                      Existing meter follow-up
                    </a>{" "}
                    · {m.work_status}
                  </p>
                ) : (
                  <p>No follow-up has been generated.</p>
                )}
                {canManage && (
                  <Action
                    run={() =>
                      api(`/meter-rules/${m.id}`, "PATCH", {
                        active: !m.active,
                        version: m.version,
                      })
                    }
                  >
                    {m.active ? "Disable" : "Enable"} meter rule
                  </Action>
                )}
              </article>
            ))}
          </>
        )}
      </State>
      {canManage && (
        <Form
          label="Create meter rule"
          onSave={(f) =>
            api(`/sites/${siteId}/meter-rules`, "POST", {
              assetId: str(f, "assetId"),
              title: str(f, "title"),
              threshold: num(f, "threshold"),
              leadDays: num(f, "leadDays"),
            })
          }
        >
          <RecordPicker siteId={siteId} label="Rule asset" />
          <Field label="Follow-up title" name="title" />
          <Field
            label="Operating-hour threshold"
            name="threshold"
            type="number"
            min="0"
            step="0.01"
          />
          <Field
            label="Due within days"
            name="leadDays"
            type="number"
            min="0"
            value={7}
          />
        </Form>
      )}
    </Panel>
  );
}
