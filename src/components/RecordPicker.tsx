import { useState } from "react";
import { useResource, type RecordData } from "../lib/api";
export function RecordPicker({
  siteId,
  kind = "assets",
  name = "assetId",
  label = "Asset",
}: {
  siteId: string;
  kind?: "assets" | "work-orders";
  name?: string;
  label?: string;
}) {
  const [q, setQ] = useState(""),
    [page, setPage] = useState(1),
    [selected, setSelected] = useState<RecordData | null>(null);
  const r = useResource<{ items: RecordData[]; total: number }>(
    `/sites/${siteId}/${kind}?limit=25&page=${page}&q=${encodeURIComponent(q)}`,
  );
  const eligible = (r.data?.items || []).filter((row) =>
    kind === "assets"
      ? row.status !== "retired"
      : row.assignee_id && !["completed", "cancelled"].includes(row.status),
  );
  const options =
    selected && !eligible.some((row) => row.id === selected.id)
      ? [selected, ...eligible]
      : eligible;
  return (
    <div className="record-picker">
      <label>
        Search {label.toLowerCase()} options
        <input
          type="search"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
        />
      </label>
      <label>
        {label}
        <select
          name={name}
          required
          value={selected?.id || ""}
          onChange={(e) =>
            setSelected(
              options.find((row) => row.id === e.target.value) || null,
            )
          }
        >
          <option value="">Choose {label.toLowerCase()}</option>
          {options.map((row) => (
            <option key={row.id} value={row.id}>
              {kind === "assets"
                ? `${row.tag} — ${row.name}`
                : `${row.title} — ${row.assignee}`}
            </option>
          ))}
        </select>
      </label>
      {r.loading && <p role="status">Loading options…</p>}
      {r.error && (
        <p role="alert">
          {r.error}{" "}
          <button type="button" onClick={r.reload}>
            Retry options
          </button>
        </p>
      )}
      {r.data && (
        <div className="toolbar">
          <button
            type="button"
            disabled={page === 1}
            onClick={() => setPage((p) => p - 1)}
          >
            Previous options
          </button>
          <span>
            Page {page} · {r.data.total} records
          </span>
          <button
            type="button"
            disabled={page * 25 >= r.data.total}
            onClick={() => setPage((p) => p + 1)}
          >
            Next options
          </button>
        </div>
      )}
    </div>
  );
}
