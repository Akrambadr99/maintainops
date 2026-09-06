import { useState } from "react";
import {
  api,
  ApiError,
  invalidateResources,
  type RecordData,
} from "../lib/api";
import { useDraft } from "../lib/useDraft";
import { Dialog } from "../components/Dialog";
import { Panel, Form, Field, num, str, Empty } from "../components/ui";
export function WorkExecution({
  work,
  manager,
  writable,
}: {
  work: RecordData;
  manager: boolean;
  writable: boolean;
}) {
  const [editing, setEditing] = useState(false),
    [submission, setSubmission] = useState(() => crypto.randomUUID()),
    [notice, setNotice] = useState("");
  return (
    <>
      {manager && writable && (
        <button type="button" onClick={() => setEditing(true)}>
          Edit work plan
        </button>
      )}
      {manager && writable && editing && (
        <WorkPlanEditor work={work} onClose={() => setEditing(false)} />
      )}
      <Panel title="Recorded labor">
        <p>
          {(work.labor || [])
            .filter((l: RecordData) => !l.voided_at)
            .reduce((n: number, l: RecordData) => n + l.minutes, 0)}{" "}
          recorded minutes. Estimates and appointment duration are separate.
          Labor rates are not captured.
        </p>
        <Empty items={work.labor || []} />
        {work.labor?.map((l: RecordData) => (
          <article key={l.id}>
            <p>
              {l.actor} · {l.minutes} minutes · {l.note} · {l.created_at}
            </p>
            {l.voided_at ? (
              <p>Voided: {l.void_reason}</p>
            ) : (
              manager && (
                <Form
                  label="Void labor entry"
                  onSave={(f) =>
                    api(`/labor/${l.id}/void`, "POST", {
                      reason: str(f, "reason"),
                    })
                  }
                >
                  <Field label="Correction reason" name="reason" />
                </Form>
              )
            )}
          </article>
        ))}
        {notice && <p role="status">{notice}</p>}
        {writable && (
          <Form
            key={submission}
            label="Record labor"
            onSave={async (f) => {
              await api(`/work-orders/${work.id}/labor`, "POST", {
                minutes: num(f, "minutes"),
                note: str(f, "note"),
                requestKey: submission,
              });
              setSubmission(crypto.randomUUID());
              setNotice("Labor recorded");
            }}
          >
            <Field
              label="Actual minutes"
              name="minutes"
              type="number"
              min="1"
            />
            <Field label="Labor note" name="note" />
          </Form>
        )}
      </Panel>
    </>
  );
}
function WorkPlanEditor({
  work,
  onClose,
}: {
  work: RecordData;
  onClose: () => void;
}) {
  const draft = useDraft(
      {
        title: work.title as string,
        description: work.description as string,
        priority: work.priority as string,
        dueDate: work.due_date as string,
        estimatedHours: work.estimated_hours as number,
      },
      work.version,
    ),
    [busy, setBusy] = useState(false);
  return (
    <Dialog
      title="Edit work plan"
      dirty={draft.dirty}
      busy={busy}
      onClose={onClose}
    >
      <p>
        Asset identity is fixed for traceability. Changing the due date does not
        move technician bookings.
      </p>
      {draft.conflict && (
        <p role="alert">
          This work changed. Your planning draft is preserved; load the latest
          revision before saving.
        </p>
      )}
      <Form
        disabled={draft.conflict}
        label="Save work plan"
        onSave={async () => {
          setBusy(true);
          try {
            await api(`/work-orders/${work.id}`, "PATCH", {
              ...draft.values,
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
          Work title
          <input
            required
            value={draft.values.title}
            onChange={(e) =>
              draft.update((v) => ({ ...v, title: e.target.value }))
            }
          />
        </label>
        <label>
          Work description
          <textarea
            maxLength={5000}
            value={draft.values.description}
            onChange={(e) =>
              draft.update((v) => ({ ...v, description: e.target.value }))
            }
          />
        </label>
        <label>
          Work priority
          <select
            value={draft.values.priority}
            onChange={(e) =>
              draft.update((v) => ({ ...v, priority: e.target.value }))
            }
          >
            {["low", "normal", "high", "critical"].map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        </label>
        <label>
          Work due date
          <input
            required
            type="date"
            value={draft.values.dueDate}
            onChange={(e) =>
              draft.update((v) => ({ ...v, dueDate: e.target.value }))
            }
          />
        </label>
        <label>
          Planned hours
          <input
            required
            type="number"
            min="0.25"
            step="0.25"
            max="1000"
            value={draft.values.estimatedHours}
            onChange={(e) =>
              draft.update((v) => ({
                ...v,
                estimatedHours: Number(e.target.value),
              }))
            }
          />
        </label>
      </Form>
      <button disabled={busy} type="button" onClick={draft.reset}>
        Discard edits and load latest work
      </button>
    </Dialog>
  );
}
