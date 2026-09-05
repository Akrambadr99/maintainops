import { useState } from "react";
import { api, ApiError, useResource, type RecordData } from "../lib/api";
import { useDraft } from "../lib/useDraft";
import { RecordPicker } from "../components/RecordPicker";
import { State } from "../components/ui";

type Line = { key: string; partId: string; quantity: number; unitCost: number };
export function PurchaseEditor({
  siteId,
  purchase,
  onSaved,
  onCancel,
}: {
  siteId: string;
  purchase?: RecordData;
  onSaved: () => void;
  onCancel?: () => void;
}) {
  const parts = useResource<RecordData[]>(`/sites/${siteId}/parts`),
    suppliers = useResource<RecordData[]>("/suppliers");
  const draft = useDraft(
    {
      supplierId: (purchase?.supplier_id || "") as string,
      workOrderId: (purchase?.work_order_id || "") as string,
      lines: (purchase?.lines.map((l: RecordData) => ({
        key: l.id,
        partId: l.part_id,
        quantity: l.quantity,
        unitCost: l.unit_cost,
      })) || [
        { key: "first", partId: "", quantity: 10, unitCost: 1000 },
      ]) as Line[],
    },
    purchase?.version || 1,
  );
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [success, setSuccess] = useState(""),
    [reset, setReset] = useState(0);
  const changeLine = (key: string, update: Partial<Line>) =>
    draft.update((v) => ({
      ...v,
      lines: v.lines.map((l) => (l.key === key ? { ...l, ...update } : l)),
    }));
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy || draft.conflict) return;
        setBusy(true);
        setError("");
        setSuccess("");
        try {
          await api(
            purchase
              ? `/purchases/${purchase.id}`
              : `/sites/${siteId}/purchases`,
            purchase ? "PATCH" : "POST",
            {
              ...draft.values,
              supplierId:
                draft.values.supplierId ||
                suppliers.data?.find((s) => s.active !== 0)?.id,
              workOrderId: draft.values.workOrderId || null,
              version: draft.baseVersion,
              lines: draft.values.lines.map((l) => ({
                ...l,
                partId: l.partId || parts.data?.[0]?.id,
              })),
            },
          );
          if (!purchase) {
            draft.reset();
            setReset((n) => n + 1);
          }
          setSuccess("Purchase draft saved");
          onSaved();
        } catch (e) {
          setError((e as Error).message);
          if (e instanceof ApiError && e.code === "STALE_VERSION")
            window.dispatchEvent(new Event("maintainops:data-changed"));
        } finally {
          setBusy(false);
        }
      }}
    >
      {draft.conflict && (
        <p role="alert">
          This purchase changed. Your edits are preserved. Discard edits to load
          the latest revision.
        </p>
      )}
      <fieldset disabled={busy}>
        <State {...suppliers}>
          <label>
            Supplier
            <select
              required
              value={
                draft.values.supplierId ||
                suppliers.data?.find((s) => s.active !== 0)?.id ||
                ""
              }
              onChange={(e) =>
                draft.update((v) => ({ ...v, supplierId: e.target.value }))
              }
            >
              {suppliers.data
                ?.filter(
                  (s) => s.active !== 0 || s.id === draft.values.supplierId,
                )
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                    {s.active === 0 ? " (archived - choose another)" : ""}
                  </option>
                ))}
            </select>
          </label>
        </State>
        <p>
          Changing the supplier preserves quantities; review agreed costs before
          submitting. Receiving adds stock; reserve it separately for work.
        </p>
        <RecordPicker
          key={`${reset}/${draft.baseVersion}`}
          siteId={siteId}
          kind="work-orders"
          name="workOrderId"
          label="Supported work"
          required={false}
          includeUnassigned
          initialRecord={
            purchase?.work_order_id
              ? { id: purchase.work_order_id, title: purchase.work_title }
              : null
          }
          onChange={(w) =>
            draft.update((v) => ({ ...v, workOrderId: w?.id || "" }))
          }
        />
        <State {...parts}>
          {draft.values.lines.map((line, index) => (
            <div
              key={line.key}
              className="panel"
              role="group"
              aria-label={`Purchase line ${index + 1}`}
            >
              <label>
                Part to purchase
                <select
                  required
                  value={line.partId || parts.data?.[0]?.id || ""}
                  onChange={(e) => {
                    const part = parts.data?.find(
                      (p) => p.id === e.target.value,
                    );
                    changeLine(line.key, {
                      partId: e.target.value,
                      unitCost: part?.unit_cost || 0,
                    });
                  }}
                >
                  {parts.data?.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Order quantity
                <input
                  type="number"
                  min="1"
                  max="1000000"
                  required
                  value={line.quantity}
                  onChange={(e) =>
                    changeLine(line.key, { quantity: Number(e.target.value) })
                  }
                />
              </label>
              <label>
                Agreed unit cost (minor currency units)
                <input
                  type="number"
                  min="0"
                  max="100000000"
                  required
                  value={line.unitCost}
                  onChange={(e) =>
                    changeLine(line.key, { unitCost: Number(e.target.value) })
                  }
                />
              </label>
              <button
                type="button"
                className="secondary"
                disabled={draft.values.lines.length === 1}
                onClick={() =>
                  draft.update((v) => ({
                    ...v,
                    lines: v.lines.filter((l) => l.key !== line.key),
                  }))
                }
              >
                Remove line {index + 1}
              </button>
            </div>
          ))}
        </State>
        <div className="button-row">
          <button
            type="button"
            className="secondary"
            disabled={draft.values.lines.length >= 100}
            onClick={() =>
              draft.update((v) => ({
                ...v,
                lines: [
                  ...v.lines,
                  {
                    key: crypto.randomUUID(),
                    partId: "",
                    quantity: 1,
                    unitCost: 0,
                  },
                ],
              }))
            }
          >
            Add purchase line
          </button>
          <button
            disabled={
              draft.conflict || !parts.data?.length || !suppliers.data?.length
            }
            type="submit"
          >
            {busy
              ? "Saving…"
              : purchase
                ? "Save purchase changes"
                : "Create purchase draft"}
          </button>
          <button
            type="button"
            className="secondary"
            onClick={() => {
              draft.reset();
              setReset((n) => n + 1);
              setError("");
            }}
          >
            Discard purchase edits
          </button>
          {onCancel && (
            <button
              type="button"
              onClick={() => {
                if (
                  !draft.dirty ||
                  window.confirm("Discard your unsaved changes?")
                )
                  onCancel();
              }}
            >
              Cancel editing
            </button>
          )}
        </div>
      </fieldset>
      {error && <p role="alert">{error}</p>}
      {success && <p role="status">{success}</p>}
    </form>
  );
}
