import { useState } from "react";
import {
  api,
  ApiError,
  invalidateResources,
  useResource,
  type RecordData,
} from "../lib/api";
import { useDraft } from "../lib/useDraft";
import { Panel, Form, State, Empty } from "../components/ui";
import { Dialog } from "../components/Dialog";
export function StockControl({
  part,
  canManage,
}: {
  part: RecordData;
  canManage: boolean;
}) {
  const [mode, setMode] = useState<"count" | "transfer" | null>(null),
    counts = useResource<RecordData[]>(`/parts/${part.id}/counts`);
  return (
    <Panel title={`Stock control: ${part.name}`}>
      <p>
        {part.on_hand} on hand / {part.on_hand - part.available} reserved /{" "}
        {part.available} available.
      </p>
      {canManage && (
        <>
          <button type="button" onClick={() => setMode("count")}>
            Record physical count
          </button>
          <button type="button" onClick={() => setMode("transfer")}>
            Transfer to another site
          </button>
        </>
      )}
      {mode && (
        <StockEditor
          key={`${part.id}/${mode}`}
          part={part}
          mode={mode}
          onClose={() => setMode(null)}
        />
      )}
      <h3>Physical count history</h3>
      <State {...counts}>
        {counts.data && (
          <>
            <Empty items={counts.data} />
            {counts.data.map((c) => (
              <p key={c.id}>
                {c.created_at} / {c.actor}: {c.before_quantity} before,{" "}
                {c.counted_quantity} counted, variance{" "}
                {c.counted_quantity - c.before_quantity}. {c.reason}
              </p>
            ))}
          </>
        )}
      </State>
    </Panel>
  );
}
function StockEditor({
  part,
  mode,
  onClose,
}: {
  part: RecordData;
  mode: "count" | "transfer";
  onClose: () => void;
}) {
  const draft = useDraft(
      {
        quantity: mode === "count" ? (part.on_hand as number) : 1,
        reason: "",
        targetSiteId: "",
      },
      part.stock_version,
    ),
    [busy, setBusy] = useState(false),
    [requestKey] = useState(() => crypto.randomUUID()),
    sites = useResource<RecordData[]>(mode === "transfer" ? "/sites" : null);
  const target = useResource<RecordData[]>(
      draft.values.targetSiteId
        ? `/sites/${draft.values.targetSiteId}/parts`
        : null,
    ),
    match = target.data?.find((p) => p.sku === part.sku);
  const title =
    mode === "count" ? "Physical stock count" : "Completed stock transfer";
  return (
    <Dialog title={title} dirty={draft.dirty} busy={busy} onClose={onClose}>
      <p>
        {mode === "count"
          ? "Count all physical stock including reserved units. Resolve shortages against reservations before applying a smaller count."
          : "Record only a physically completed transfer. Both sites must have the same SKU. Confirm that the parts are interchangeable. No in-transit balance or reservation is created."}
      </p>
      <p>
        Source: {part.name} ({part.sku}); {part.on_hand} on hand,{" "}
        {part.available} available.
      </p>
      {draft.conflict && (
        <p role="alert">
          Stock changed after you began. Your draft is preserved; reload the
          stock snapshot and recount before saving.
        </p>
      )}
      <Form
        label={
          mode === "count"
            ? "Apply physical count"
            : "Record completed transfer"
        }
        disabled={draft.conflict}
        onSave={async () => {
          if (
            mode === "transfer" &&
            (!match || target.loading || target.refreshing)
          )
            throw new Error(
              "Wait for the matching receiving catalog before transferring",
            );
          setBusy(true);
          try {
            await api(`/parts/${part.id}/${mode}`, "POST", {
              reason: draft.values.reason,
              stockVersion: draft.baseVersion,
              requestKey,
              ...(mode === "count"
                ? { countedQuantity: draft.values.quantity }
                : {
                    quantity: draft.values.quantity,
                    targetSiteId: draft.values.targetSiteId,
                  }),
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
        {mode === "transfer" && (
          <>
            <State {...sites}>
              <label>
                Receiving site
                <select
                  required
                  value={draft.values.targetSiteId}
                  onChange={(e) =>
                    draft.update((v) => ({
                      ...v,
                      targetSiteId: e.target.value,
                      quantity: 1,
                    }))
                  }
                >
                  <option value="">Choose site</option>
                  {sites.data
                    ?.filter((s) => s.id !== part.site_id)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                </select>
              </label>
            </State>
            {draft.values.targetSiteId && (
              <State {...target}>
                {match ? (
                  <p>
                    Receiving catalog: {match.name} ({match.sku}) /{" "}
                    {match.on_hand} on hand.
                  </p>
                ) : (
                  <p role="alert">
                    Create the matching SKU at the receiving site before
                    transferring stock.
                  </p>
                )}
              </State>
            )}
          </>
        )}
        <label>
          {mode === "count" ? "Counted physical quantity" : "Transfer quantity"}
          <input
            type="number"
            required
            min={mode === "count" ? 0 : 1}
            max={1000000}
            value={draft.values.quantity}
            onChange={(e) =>
              draft.update((v) => ({ ...v, quantity: Number(e.target.value) }))
            }
          />
        </label>
        <label>
          Stock operation reason
          <input
            required
            value={draft.values.reason}
            onChange={(e) =>
              draft.update((v) => ({ ...v, reason: e.target.value }))
            }
          />
        </label>
      </Form>
      <button type="button" disabled={busy} onClick={draft.reset}>
        Discard edits and reload stock snapshot
      </button>
    </Dialog>
  );
}
