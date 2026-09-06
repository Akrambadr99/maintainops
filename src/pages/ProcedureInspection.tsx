import { useState } from "react";
import {
  api,
  ApiError,
  invalidateResources,
  useResource,
  type RecordData,
} from "../lib/api";
import { useDraft } from "../lib/useDraft";
import { RecordPicker } from "../components/RecordPicker";
import { Form, State, Panel } from "../components/ui";
export function ProcedureInspection({ siteId }: { siteId: string }) {
  const r = useResource<RecordData[]>(`/sites/${siteId}/procedures`),
    [asset, setAsset] = useState(""),
    [selected, setSelected] = useState(""),
    [sequence, setSequence] = useState(0),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false);
  const p = r.data?.find((p) => p.id === selected);
  return (
    <Panel title="Procedure inspection">
      <fieldset disabled={busy}>
        <p>
          Use a reusable procedure from <a href="#plans">Preventive plans</a>.
          Changing asset or procedure clears unsaved findings. Every step
          requires a result; failed findings create one linked corrective order.
        </p>
        <RecordPicker
          siteId={siteId}
          onChange={(a) => {
            setAsset(a?.id || "");
            setNotice("");
          }}
        />
        <State {...r}>
          <label>
            Inspection procedure
            <select
              value={selected}
              onChange={(e) => {
                setSelected(e.target.value);
                setNotice("");
              }}
            >
              <option value="">Choose procedure</option>
              {r.data?.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
          </label>
        </State>
        {notice && <p role="status">{notice}</p>}
        {asset && p && (
          <Findings
            key={`${asset}/${selected}/${sequence}`}
            assetId={asset}
            procedure={p}
            onBusy={setBusy}
            onSaved={() => {
              setNotice("Inspection recorded with its procedure revision");
              setSequence((n) => n + 1);
            }}
          />
        )}
      </fieldset>
    </Panel>
  );
}
function Findings({
  assetId,
  procedure,
  onSaved,
  onBusy,
}: {
  assetId: string;
  procedure: RecordData;
  onSaved: () => void;
  onBusy: (busy: boolean) => void;
}) {
  const draft = useDraft(
      {
        notes: "",
        dueDate: "",
        checks: (procedure.steps as string[]).map((label) => ({
          label,
          result: "",
          note: "",
        })),
      },
      procedure.version,
    ),
    [requestKey] = useState(() => crypto.randomUUID());
  return (
    <>
      <p>
        Procedure revision {draft.baseVersion}; recorded results preserve these
        step labels.
      </p>
      {draft.conflict && (
        <p role="alert">
          The procedure changed. Your findings remain attached to the previous
          revision; reload and review the new checklist before submitting.
        </p>
      )}
      <Form
        label="Submit procedure inspection"
        disabled={draft.conflict}
        onSave={async () => {
          onBusy(true);
          try {
            await api(`/assets/${assetId}/procedure-inspections`, "POST", {
              procedureId: procedure.id,
              procedureVersion: draft.baseVersion,
              requestKey,
              notes: draft.values.notes,
              dueDate: draft.values.dueDate,
              checks: draft.values.checks.map((c) => ({
                passed: c.result === "pass",
                note: c.note,
              })),
            });
            onSaved();
          } catch (e) {
            if (e instanceof ApiError && e.code === "STALE_VERSION")
              invalidateResources();
            throw e;
          } finally {
            onBusy(false);
          }
        }}
      >
        {draft.values.checks.map((c, i) => (
          <fieldset key={i}>
            <legend>{c.label}</legend>
            <label>
              Finding for {c.label}
              <select
                required
                value={c.result}
                onChange={(e) =>
                  draft.update((v) => ({
                    ...v,
                    checks: v.checks.map((c, j) =>
                      i === j ? { ...c, result: e.target.value } : c,
                    ),
                  }))
                }
              >
                <option value="">Choose result</option>
                <option value="pass">Pass</option>
                <option value="fail">Fail</option>
              </select>
            </label>
            <label>
              Evidence for {c.label}
              <input
                required={c.result === "fail"}
                minLength={c.result === "fail" ? 5 : undefined}
                maxLength={1000}
                value={c.note}
                onChange={(e) =>
                  draft.update((v) => ({
                    ...v,
                    checks: v.checks.map((c, j) =>
                      i === j ? { ...c, note: e.target.value } : c,
                    ),
                  }))
                }
              />
            </label>
          </fieldset>
        ))}
        <label>
          Inspection summary
          <textarea
            required
            minLength={5}
            maxLength={5000}
            value={draft.values.notes}
            onChange={(e) =>
              draft.update((v) => ({ ...v, notes: e.target.value }))
            }
          />
        </label>
        <label>
          Follow-up work due date
          <input
            required
            type="date"
            value={draft.values.dueDate}
            onChange={(e) =>
              draft.update((v) => ({ ...v, dueDate: e.target.value }))
            }
          />
        </label>
      </Form>
      <button type="button" onClick={draft.reset}>
        Discard findings and reload procedure
      </button>
    </>
  );
}
