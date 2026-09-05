import { useState } from "react";
import { MeterRules } from "./MeterRules";
import { RecordPicker } from "../components/RecordPicker";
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
  canManage,
  mode,
}: {
  siteId: string;
  canWrite: boolean;
  canManage: boolean;
  mode: "inspections" | "meters";
}) {
  const [asset, setAsset] = useState<string>("");
  const r = useResource<RecordData[]>(`/sites/${siteId}/${mode}`);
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
      {mode === "meters" && (
        <MeterRules siteId={siteId} canManage={canManage} />
      )}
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
            <RecordPicker
              siteId={siteId}
              onChange={(a) => setAsset(a?.id || "")}
            />
            <p>Changing the asset clears measurement and inspection fields.</p>
            <div key={asset}>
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
            </div>
          </Form>
        </Panel>
      )}
    </>
  );
}
