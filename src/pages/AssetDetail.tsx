import { useEffect } from "react";
import { api, useResource } from "../lib/api";
import {
  State,
  Panel,
  Form,
  Field,
  Select,
  str,
  Badge,
  Empty,
} from "../components/ui";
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
        <>
          <Panel title={r.data.name}>
            <p>
              {r.data.tag} · {r.data.category} · <Badge value={r.data.status} />
            </p>
            <p>
              Serial: {r.data.serial || "Not recorded"} · Warranty:{" "}
              {r.data.warranty_until || "Not recorded"}
            </p>
            <a href="#assets">Back to inventory</a>
          </Panel>
          <Panel title="Maintenance history">
            <Empty items={r.data.history} />
            {r.data.history.map((h: any) => (
              <article key={h.id}>
                <time>{h.created_at}</time>
                <p>{h.summary}</p>
                {h.work_order_id && (
                  <a href={`#work-order/${h.work_order_id}`}>View work order</a>
                )}
              </article>
            ))}
          </Panel>
          {canManage && (
            <Panel title="Update asset">
              <Form
                key={r.data.version}
                onSave={async (f) => {
                  await api(`/assets/${id}`, "PATCH", {
                    name: str(f, "name"),
                    tag: r.data.tag,
                    category: str(f, "category"),
                    locationId: r.data.location_id,
                    serial: str(f, "serial"),
                    warrantyUntil: str(f, "warrantyUntil") || null,
                    status: str(f, "status"),
                    version: r.data.version,
                  });
                  r.reload();
                }}
              >
                <Field label="Name" name="name" value={r.data.name} />
                <Field
                  label="Category"
                  name="category"
                  value={r.data.category}
                />
                <Field
                  label="Serial number"
                  name="serial"
                  value={r.data.serial}
                  required={false}
                />
                <Field
                  label="Warranty until"
                  name="warrantyUntil"
                  type="date"
                  value={r.data.warranty_until || ""}
                  required={false}
                />
                <Select
                  name="status"
                  label="Asset status"
                  value={r.data.status}
                >
                  <option value="operational">Operational</option>
                  <option value="maintenance">Maintenance</option>
                  <option value="retired">Retired</option>
                </Select>
              </Form>
            </Panel>
          )}
        </>
      )}
    </State>
  );
}
