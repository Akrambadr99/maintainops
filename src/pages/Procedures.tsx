import { useState } from "react";
import {
  api,
  ApiError,
  invalidateResources,
  useResource,
  type RecordData,
} from "../lib/api";
import { useDraft } from "../lib/useDraft";
import { Panel, State, Form, Field, str, Empty } from "../components/ui";
import { Dialog } from "../components/Dialog";
export function Procedures({
  siteId,
  canManage,
}: {
  siteId: string;
  canManage: boolean;
}) {
  const r = useResource<RecordData[]>(`/sites/${siteId}/procedures`),
    [editing, setEditing] = useState<string | null>(null);
  return (
    <Panel title="Reusable procedures">
      <p>
        Each line is a required step. Generated work keeps its procedure
        revision and ordered steps. Later edits apply only to future work.
      </p>
      <State {...r}>
        {r.data && (
          <>
            <Empty items={r.data} />
            {r.data.map((p) => (
              <article key={p.id}>
                <h3>
                  {p.title} · Revision {p.version}
                </h3>
                <ol>
                  {p.steps.map((s: string, i: number) => (
                    <li key={i}>{s}</li>
                  ))}
                </ol>
                {canManage && (
                  <button type="button" onClick={() => setEditing(p.id)}>
                    Edit procedure
                  </button>
                )}
                {canManage && editing === p.id && (
                  <ProcedureEditor
                    key={p.id}
                    procedure={p}
                    onClose={() => setEditing(null)}
                  />
                )}
              </article>
            ))}
          </>
        )}
      </State>
      {canManage && (
        <Form
          label="Create procedure"
          onSave={(f) =>
            api(`/sites/${siteId}/procedures`, "POST", {
              title: str(f, "title"),
              steps: str(f, "steps")
                .split("\n")
                .map((s) => s.trim())
                .filter(Boolean),
            })
          }
        >
          <Field label="Procedure title" name="title" />
          <label>
            Procedure steps (one per line)
            <textarea name="steps" required maxLength={20000} />
          </label>
        </Form>
      )}
    </Panel>
  );
}
function ProcedureEditor({
  procedure,
  onClose,
}: {
  procedure: RecordData;
  onClose: () => void;
}) {
  const draft = useDraft(
      {
        title: procedure.title as string,
        steps: procedure.steps.join("\n") as string,
      },
      procedure.version,
    ),
    [busy, setBusy] = useState(false);
  return (
    <Dialog
      title="Edit procedure"
      dirty={draft.dirty}
      busy={busy}
      onClose={onClose}
    >
      {draft.conflict && (
        <p role="alert">
          This procedure changed. Your edits are preserved; review the latest
          revision before saving.
        </p>
      )}
      <Form
        label="Save procedure revision"
        disabled={draft.conflict}
        onSave={async () => {
          setBusy(true);
          try {
            await api(`/procedures/${procedure.id}`, "PATCH", {
              title: draft.values.title,
              steps: draft.values.steps
                .split("\n")
                .map((s) => s.trim())
                .filter(Boolean),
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
          Revised procedure title
          <input
            required
            value={draft.values.title}
            onChange={(e) =>
              draft.update((v) => ({ ...v, title: e.target.value }))
            }
          />
        </label>
        <label>
          Revised procedure steps
          <textarea
            required
            maxLength={20000}
            value={draft.values.steps}
            onChange={(e) =>
              draft.update((v) => ({ ...v, steps: e.target.value }))
            }
          />
        </label>
      </Form>
      <button type="button" disabled={busy} onClick={draft.reset}>
        Discard edits and load latest procedure
      </button>
    </Dialog>
  );
}
