import { ProcedureInspection } from "./ProcedureInspection";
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
  const [asset, setAsset] = useState<string>(""),
    [format, setFormat] = useState("quick"),
    [requestKey, setRequestKey] = useState(() => crypto.randomUUID());
  const r = useResource<RecordData[]>(`/sites/${siteId}/${mode}`);
  const focused = new URLSearchParams(window.location.hash.split("?")[1]).get(
    "record",
  );
  return (
    <>
      {focused && (
        <p>
          <a href="#inspections">Show all records</a>
        </p>
      )}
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
              <Empty
                items={r.data.filter(
                  (record) => !focused || record.id === focused,
                )}
              />
              {r.data
                .filter((x) => !focused || x.id === focused)
                .map((x) => (
                  <article key={x.id}>
                    <h3>{x.asset}</h3>
                    {mode === "inspections" ? (
                      <>
                        <p>
                          {x.result}: {x.notes}
                        </p>
                        <p>
                          {x.actor} / {x.created_at}
                        </p>
                        {x.procedure_snapshot && (
                          <details>
                            <summary>
                              {x.procedure_snapshot.title} / revision{" "}
                              {x.procedure_snapshot.version}
                            </summary>
                            <ul>
                              {x.procedure_snapshot.checks.map(
                                (c: RecordData, i: number) => (
                                  <li key={i}>
                                    {c.label}: {c.passed ? "pass" : "fail"}.{" "}
                                    {c.note}
                                  </li>
                                ),
                              )}
                            </ul>
                          </details>
                        )}
                        {x.work_order_id && (
                          <a href={`#work-order/${x.work_order_id}`}>
                            Corrective work order
                          </a>
                        )}
                        {x.work_status && (
                          <p>Corrective work: {x.work_status}</p>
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
      {canWrite && mode === "inspections" && (
        <label>
          Inspection format
          <select value={format} onChange={(e) => setFormat(e.target.value)}>
            <option value="quick">Quick inspection</option>
            <option value="procedure">Procedure checklist</option>
          </select>
        </label>
      )}
      {canWrite && mode === "inspections" && format === "procedure" && (
        <ProcedureInspection key={siteId} siteId={siteId} />
      )}
      {canWrite && (mode !== "inspections" || format === "quick") && (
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
                      requestKey,
                      result: str(f, "result"),
                      notes: str(f, "notes"),
                      dueDate: str(f, "dueDate"),
                    }
                  : {
                      value: num(f, "value"),
                      recordedAt: new Date(str(f, "recordedAt")).toISOString(),
                    },
              );
              setRequestKey(crypto.randomUUID());
              r.reload();
            }}
          >
            <RecordPicker
              siteId={siteId}
              onChange={(a) => setAsset(a?.id || "")}
            />
            <p>Changing the asset clears measurement and inspection fields.</p>
            <div key={`${asset}/${requestKey}`}>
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
