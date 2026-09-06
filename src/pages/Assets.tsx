import { useState } from "react";
import { api, useResource, type RecordData } from "../lib/api";
import { useDebouncedValue } from "../lib/useDebouncedValue";
import {
  Form,
  Field,
  Select,
  Panel,
  State,
  Empty,
  str,
} from "../components/ui";
import { RecordPicker } from "../components/RecordPicker";
export function Assets({
  siteId,
  canManage,
}: {
  siteId: string;
  canManage: boolean;
}) {
  const [q, setQ] = useState(
      new URLSearchParams(window.location.hash.split("?")[1] || "").get("q") ||
        "",
    ),
    [page, setPage] = useState(1);
  const search = useDebouncedValue(q);
  const resource = useResource(
    `/sites/${siteId}/assets?q=${encodeURIComponent(search)}&page=${page}`,
  );
  const locations = useResource<RecordData[]>(`/sites/${siteId}/locations`);
  return (
    <>
      <Panel title="Asset inventory">
        <label>
          Search assets
          <input
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            type="search"
          />
        </label>
        <State {...resource}>
          {resource.data && (
            <>
              <p>{resource.data.total} assets</p>
              <table>
                <thead>
                  <tr>
                    <th>Tag</th>
                    <th>Asset</th>
                    <th>Location</th>
                    <th>Parent asset</th>
                    <th>Warranty</th>
                  </tr>
                </thead>
                <tbody>
                  {resource.data.items.map((a: RecordData) => (
                    <tr key={a.id}>
                      <td>{a.tag}</td>
                      <td>
                        <a href={`#asset/${a.id}`}>{a.name}</a>
                      </td>
                      <td>{a.location}</td>
                      <td>{a.parent_name ? `${a.parent_tag} — ${a.parent_name}` : "Top level"}</td>
                      <td>{a.warranty_until || "Not recorded"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <Empty items={resource.data.items} />
              <div className="toolbar">
                <button
                  type="button"
                  disabled={page === 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Previous
                </button>
                <span>Page {page}</span>
                <button
                  type="button"
                  disabled={page * 12 >= resource.data.total}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </button>
              </div>
            </>
          )}
        </State>
      </Panel>
      {canManage && (
        <Panel title="Register asset">
          <Form
            label="Create asset"
            onSave={async (f) => {
              await api(`/sites/${siteId}/assets`, "POST", {
                name: str(f, "name"),
                tag: str(f, "tag"),
                category: str(f, "category"),
                locationId: str(f, "locationId"),
                serial: str(f, "serial"),
                warrantyUntil: str(f, "warrantyUntil") || null,
                parentAssetId: str(f, "parentAssetId") || null,
              });
              resource.reload();
            }}
          >
            <Field name="name" label="Asset name" />
            <Field name="tag" label="Asset tag" />
            <Field name="category" label="Category" />
            <Select name="locationId" label="Location">
              {locations.data?.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </Select>
            <Field name="serial" label="Serial number" required={false} />
            <RecordPicker siteId={siteId} name="parentAssetId" label="Parent asset" required={false} />
            <Field
              name="warrantyUntil"
              label="Warranty until"
              type="date"
              required={false}
            />
          </Form>
        </Panel>
      )}
    </>
  );
}
