import { useEffect, useState } from "react";
import { api, ApiError, useResource, type RecordData } from "../lib/api";
import { State, Panel, Badge, Empty } from "../components/ui";
import { Dialog } from "../components/Dialog";
import { DataTable } from "../components/DataTable";
import { useDraft } from "../lib/useDraft";
import { RecordPicker } from "../components/RecordPicker";

export function AssetDetail({
  id,
  canManage,
  onSite,
}: {
  id: string;
  canManage: boolean;
  onSite: (siteId: string) => void;
}) {
  const r = useResource(`/assets/${id}`);
  const recordSite = r.data?.site_id;
  useEffect(() => {
    if (recordSite) onSite(recordSite);
  }, [recordSite, onSite]);
  return (
    <State {...r}>
      {r.data && (
        <AssetContent
          key={id}
          asset={r.data}
          canManage={canManage}
          reload={r.reload}
        />
      )}
    </State>
  );
}
function AssetContent({
  asset,
  canManage,
  reload,
}: {
  asset: RecordData;
  canManage: boolean;
  reload: () => void;
}) {
  const [editing, setEditing] = useState(false);
  return (
    <>
      <Panel title={asset.name}>
        <p>
          {asset.tag} · {asset.category} · <Badge value={asset.status} />
        </p>
        <p>
          Parent: {asset.parent ? <a href={`#asset/${asset.parent.id}`}>{asset.parent.tag} — {asset.parent.name}</a> : "Top level"}
        </p>
        <p>
          Serial: {asset.serial || "Not recorded"} · Warranty:{" "}
          {asset.warranty_until || "Not recorded"}
        </p>
        <a href="#assets">Back to inventory</a>
        {canManage && (
          <div className="button-row">
            <button type="button" onClick={() => setEditing(true)}>
              Edit asset
            </button>
          </div>
        )}
      </Panel>
      <Panel title="Child assets">
        <Empty items={asset.children || []} />
        {asset.children?.map((child: RecordData) => <p key={child.id}><a href={`#asset/${child.id}`}>{child.tag} — {child.name}</a> <Badge value={child.status} /></p>)}
      </Panel>
      <Panel title="Related work">
        <DataTable
          caption="Asset work orders"
          rows={asset.workOrders || []}
          columns={[
            {
              key: "title",
              label: "Work",
              render: (w: RecordData) => (
                <a href={`#work-order/${w.id}`}>{w.title}</a>
              ),
            },
            {
              key: "status",
              label: "Status",
              render: (w: RecordData) => <Badge value={w.status} />,
            },
            { key: "due", label: "Due", render: (w: RecordData) => w.due_date },
          ]}
        />
      </Panel>
      <Panel title="Incidents">
        <Empty items={asset.incidents || []} />
        {asset.incidents?.map((i: RecordData) => (
          <article key={i.id}>
            <strong>{i.title}</strong> <Badge value={i.status} />
            <p>
              {i.resolution ||
                "Resolution remains outstanding independently of work completion."}
            </p>
            {i.work_order_id && (
              <a href={`#work-order/${i.work_order_id}`}>Corrective work</a>
            )}
          </article>
        ))}
        <a href="#incidents">Manage site incidents</a>
      </Panel>
      <Panel title="Maintenance history">
        <Empty items={asset.history} />
        {asset.history.map((h: RecordData) => (
          <article key={h.id}>
            <time>{h.created_at}</time>
            <p>{h.summary}</p>
            {h.work_order_id && (
              <a href={`#work-order/${h.work_order_id}`}>View work order</a>
            )}
          </article>
        ))}
      </Panel>
      {canManage && editing && (
        <AssetEditor
          asset={asset}
          reload={reload}
          onClose={() => setEditing(false)}
        />
      )}
    </>
  );
}
function AssetEditor({
  asset,
  reload,
  onClose,
}: {
  asset: RecordData;
  reload: () => void;
  onClose: () => void;
}) {
  const locations = useResource<RecordData[]>(
    `/sites/${asset.site_id}/locations`,
  );
  const draft = useDraft(
    {
      name: asset.name as string,
      tag: asset.tag as string,
      category: asset.category as string,
      locationId: asset.location_id as string,
      serial: asset.serial as string,
      warrantyUntil: (asset.warranty_until || "") as string,
      parentAssetId: (asset.parent_asset_id || "") as string,
      status: asset.status as string,
    },
    asset.version,
  );
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const change = (field: keyof typeof draft.values, value: string) =>
    draft.update((v) => ({ ...v, [field]: value }));
  return (
    <Dialog
      title="Edit asset"
      dirty={draft.dirty}
      busy={busy}
      onClose={onClose}
    >
      <p>
        Retirement requires closed work, paused preventive plans and resolved
        incidents. History is retained.
      </p>
      {draft.conflict && (
        <p role="alert">
          This asset changed while you were editing. Your draft is preserved.
          Review the latest record before saving.
        </p>
      )}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy || draft.conflict) return;
          setBusy(true);
          setError("");
          try {
            await api(`/assets/${asset.id}`, "PATCH", {
              ...draft.values,
              warrantyUntil: draft.values.warrantyUntil || null,
              version: draft.baseVersion,
            });
            onClose();
            reload();
          } catch (e) {
            setError((e as Error).message);
            if (e instanceof ApiError && e.code === "STALE_VERSION") reload();
          } finally {
            setBusy(false);
          }
        }}
      >
        <fieldset disabled={busy}>
          {(
            [
              ["name", "Name"],
              ["tag", "Asset tag"],
              ["category", "Category"],
              ["serial", "Serial number"],
              ["warrantyUntil", "Warranty until"],
            ] as const
          ).map(([key, label]) => (
            <label key={key}>
              {label}
              <input
                value={draft.values[key]}
                type={key === "warrantyUntil" ? "date" : "text"}
                required={!["serial", "warrantyUntil"].includes(key)}
                onChange={(e) => change(key, e.target.value)}
              />
            </label>
          ))}
          <State {...locations}>
            <label>
              Location
              <select
                required
                value={draft.values.locationId}
                onChange={(e) => change("locationId", e.target.value)}
              >
                {locations.data?.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>
            </label>
          </State>
          <RecordPicker
            siteId={asset.site_id}
            name="parentAssetId"
            label="Parent asset"
            required={false}
            initialRecord={asset.parent}
            onChange={(parent) => change("parentAssetId", parent?.id || "")}
          />
          <label>
            Asset status
            <select
              value={draft.values.status}
              onChange={(e) => change("status", e.target.value)}
            >
              <option value="operational">Operational</option>
              <option value="maintenance">Maintenance</option>
              <option value="retired">Retired</option>
            </select>
          </label>
          <div className="button-row">
            <button
              disabled={draft.conflict || !draft.dirty || !locations.data}
              type="submit"
            >
              {busy ? "Saving…" : "Save asset"}
            </button>
            <button
              type="button"
              className="secondary"
              onClick={() => {
                draft.reset();
                setError("");
              }}
            >
              Discard edits and use latest
            </button>
          </div>
        </fieldset>
        {busy && <p role="status">Saving asset…</p>}
        {error && <p role="alert">{error}</p>}
      </form>
    </Dialog>
  );
}
