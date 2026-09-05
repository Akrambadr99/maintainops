import { useState } from "react";
import {
  api,
  ApiError,
  invalidateResources,
  type RecordData,
} from "../lib/api";
import { useDraft } from "../lib/useDraft";
import { Dialog } from "../components/Dialog";
import { Form } from "../components/ui";
export function SupplierEditor({
  supplier,
  onClose,
}: {
  supplier: RecordData;
  onClose: () => void;
}) {
  const draft = useDraft(
      {
        name: supplier.name as string,
        email: supplier.email as string,
        leadDays: supplier.lead_days as number,
        active: !!supplier.active,
      },
      supplier.version,
    ),
    [busy, setBusy] = useState(false);
  return (
    <Dialog
      title="Edit supplier"
      dirty={draft.dirty}
      busy={busy}
      onClose={onClose}
    >
      <p>
        Archiving blocks new purchasing needs. Existing submitted commitments
        and receipt history remain available.
      </p>
      {draft.conflict && (
        <p role="alert">
          Supplier changed. Your draft is preserved; reload the latest supplier
          before saving.
        </p>
      )}
      <Form
        label="Save supplier"
        disabled={draft.conflict}
        onSave={async () => {
          setBusy(true);
          try {
            await api(`/suppliers/${supplier.id}`, "PATCH", {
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
          Supplier display name
          <input
            required
            value={draft.values.name}
            onChange={(e) =>
              draft.update((v) => ({ ...v, name: e.target.value }))
            }
          />
        </label>
        <label>
          Supplier order email
          <input
            type="email"
            required
            value={draft.values.email}
            onChange={(e) =>
              draft.update((v) => ({ ...v, email: e.target.value }))
            }
          />
        </label>
        <label>
          Standard lead days
          <input
            type="number"
            min={0}
            max={365}
            required
            value={draft.values.leadDays}
            onChange={(e) =>
              draft.update((v) => ({ ...v, leadDays: Number(e.target.value) }))
            }
          />
        </label>
        <label>
          <input
            type="checkbox"
            checked={draft.values.active}
            onChange={(e) =>
              draft.update((v) => ({ ...v, active: e.target.checked }))
            }
          />
          Active for new purchases
        </label>
      </Form>
      <button disabled={busy} type="button" onClick={draft.reset}>
        Discard edits and reload supplier
      </button>
    </Dialog>
  );
}
