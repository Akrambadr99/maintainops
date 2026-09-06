import { useState } from "react";
import { Procedures } from "./Procedures";
import { useDraft } from "../lib/useDraft";
import { Dialog } from "../components/Dialog";
import { ApiError, invalidateResources } from "../lib/api";
import { RecordPicker } from "../components/RecordPicker";
import { api, useResource, type RecordData } from "../lib/api";
import {
  Panel,
  State,
  Form,
  Field,
  Action,
  str,
  num,
  Empty,
  Select,
} from "../components/ui";
export function Plans({
  siteId,
  canManage,
}: {
  siteId: string;
  canManage: boolean;
}) {
  const r = useResource<RecordData[]>(`/sites/${siteId}/plans`),
    procedures = useResource<RecordData[]>(`/sites/${siteId}/procedures`);
  const [editing, setEditing] = useState<string | null>(null);
  return (
    <>
      <Procedures siteId={siteId} canManage={canManage} />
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
                  <p>
                    {p.procedure_title
                      ? `Future work uses ${p.procedure_title}, currently revision ${p.procedure_version}`
                      : "Standard return-to-service check only"}
                  </p>
                  <ul>
                    {p.occurrences?.map((o: RecordData) => (
                      <li key={o.id}>
                        <a href={`#work-order/${o.id}`}>
                          Generated work: {o.due_date}
                        </a>{" "}
                        · {o.status}
                      </li>
                    ))}
                  </ul>
                  {canManage && (
                    <button type="button" onClick={() => setEditing(p.id)}>
                      Edit plan
                    </button>
                  )}
                  {canManage && editing === p.id && (
                    <PlanEditor
                      key={p.id}
                      plan={p}
                      procedures={procedures.data || []}
                      onClose={() => setEditing(null)}
                    />
                  )}
                  {canManage && (
                    <>
                      <Action
                        run={async () => {
                          await api(`/plans/${p.id}`, "PATCH", {
                            active: !p.active,
                            version: p.version,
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
                procedureId: str(f, "procedureId") || null,
              });
              r.reload();
            }}
          >
            <Field label="Plan title" name="title" />
            <RecordPicker siteId={siteId} />
            <Select label="Plan procedure" name="procedureId" required={false}>
              <option value="">Standard safety check only</option>
              {procedures.data?.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title} (revision {p.version})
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

function PlanEditor({
  plan,
  procedures,
  onClose,
}: {
  plan: RecordData;
  procedures: RecordData[];
  onClose: () => void;
}) {
  const draft = useDraft(
      {
        title: plan.title as string,
        intervalDays: plan.interval_days as number,
        nextDue: plan.next_due as string,
        procedureId: (plan.procedure_id || "") as string,
      },
      plan.version,
    ),
    [busy, setBusy] = useState(false);
  return (
    <Dialog
      title="Edit preventive plan"
      dirty={draft.dirty}
      busy={busy}
      onClose={onClose}
    >
      <p>
        Changes apply to future occurrences. The next due date must follow every
        already generated occurrence.
      </p>
      {draft.conflict && (
        <p role="alert">
          This plan changed. Your draft is preserved; review the latest values
          before saving.
        </p>
      )}
      <Form
        label="Save plan changes"
        disabled={draft.conflict}
        onSave={async () => {
          setBusy(true);
          try {
            await api(`/plans/${plan.id}/configuration`, "PUT", {
              ...draft.values,
              procedureId: draft.values.procedureId || null,
              version: draft.baseVersion,
            });
            onClose();
          } catch (e) {
            if (e instanceof ApiError && e.code === "STALE_VERSION")
              invalidateResources();
            throw e;
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          Revised plan title
          <input
            required
            value={draft.values.title}
            onChange={(e) =>
              draft.update((v) => ({ ...v, title: e.target.value }))
            }
          />
        </label>
        <label>
          Revised interval in days
          <input
            required
            type="number"
            min="1"
            max="3650"
            value={draft.values.intervalDays}
            onChange={(e) =>
              draft.update((v) => ({
                ...v,
                intervalDays: Number(e.target.value),
              }))
            }
          />
        </label>
        <label>
          Next due date
          <input
            required
            type="date"
            value={draft.values.nextDue}
            onChange={(e) =>
              draft.update((v) => ({ ...v, nextDue: e.target.value }))
            }
          />
        </label>
        <label>
          Revised plan procedure
          <select
            value={draft.values.procedureId}
            onChange={(e) =>
              draft.update((v) => ({ ...v, procedureId: e.target.value }))
            }
          >
            <option value="">Standard safety check only</option>
            {procedures.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>
        </label>
      </Form>
      <button disabled={busy} type="button" onClick={draft.reset}>
        Discard edits and load latest plan
      </button>
    </Dialog>
  );
}
