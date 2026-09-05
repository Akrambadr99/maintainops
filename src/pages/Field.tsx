import { api, useResource, type RecordData } from "../lib/api";
import {
  Panel,
  State,
  Form,
  Field as Input,
  Select,
  str,
  num,
  Empty,
} from "../components/ui";
export function FieldWork({
  siteId,
  canWrite,
  mode,
}: {
  siteId: string;
  canWrite: boolean;
  mode: "inspections" | "meters";
}) {
  const r = useResource<RecordData[]>(`/sites/${siteId}/${mode}`),
    assets = useResource(`/sites/${siteId}/assets?limit=100`);
  return (
    <>
      <Panel
        title={
          mode === "inspections"
            ? "Inspection records"
            : "Meter reading history"
        }
      >
        <State {...r}>
          {r.data && (
            <>
              <Empty items={r.data} />
              {r.data.map((x) => (
                <article key={x.id}>
                  <h3>{x.asset}</h3>
                  {mode === "inspections" ? (
                    <>
                      <p>
                        {x.result}: {x.notes}
                      </p>
                      {x.work_order_id && (
                        <a href={`#work-order/${x.work_order_id}`}>
                          Corrective work order
                        </a>
                      )}
                    </>
                  ) : (
                    <p>
                      {x.value} operating hours ·{" "}
                      {new Date(x.recorded_at).toLocaleString()}
                    </p>
                  )}
                </article>
              ))}
            </>
          )}
        </State>
      </Panel>
      {canWrite && (
        <Panel
          title={
            mode === "inspections"
              ? "Record inspection"
              : "Record meter reading"
          }
        >
          <Form
            label="Record result"
            onSave={async (f) => {
              await api(
                `/assets/${str(f, "assetId")}/${mode}`,
                "POST",
                mode === "inspections"
                  ? {
                      result: str(f, "result"),
                      notes: str(f, "notes"),
                      dueDate: str(f, "dueDate"),
                    }
                  : {
                      value: num(f, "value"),
                      recordedAt: new Date(str(f, "recordedAt")).toISOString(),
                    },
              );
              r.reload();
            }}
          >
            <Select label="Asset" name="assetId">
              {assets.data?.items.map((a: RecordData) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </Select>
            {mode === "inspections" ? (
              <>
                <Select label="Inspection result" name="result">
                  <option value="pass">Pass</option>
                  <option value="fail">Fail — create corrective work</option>
                </Select>
                <label>
                  Inspection notes
                  <textarea name="notes" required minLength={5} />
                </label>
                <Input
                  label="Corrective work due date"
                  name="dueDate"
                  type="date"
                />
              </>
            ) : (
              <>
                <Input
                  label="Operating hours"
                  name="value"
                  type="number"
                  min="0"
                  step="0.01"
                />
                <Input
                  label="Reading time (device local time)"
                  name="recordedAt"
                  type="datetime-local"
                />
              </>
            )}
          </Form>
        </Panel>
      )}
    </>
  );
}
