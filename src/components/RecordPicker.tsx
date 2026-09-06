import { useState } from "react";
import { useResource, type RecordData } from "../lib/api";
import { useDebouncedValue } from "../lib/useDebouncedValue";
export function RecordPicker({
  siteId,
  kind = "assets",
  name = "assetId",
  label = "Asset",
  required = true,
  includeUnassigned = false,
  initialRecord = null,
  onChange,
}: {
  siteId: string;
  kind?: "assets" | "work-orders";
  name?: string;
  label?: string;
  required?: boolean;
  includeUnassigned?: boolean;
  initialRecord?: RecordData | null;
  onChange?: (record: RecordData | null) => void;
}) {
  const [q, setQ] = useState(""),
    [page, setPage] = useState(1),
    [selected, setSelected] = useState<RecordData | null>(initialRecord);
  const search = useDebouncedValue(q);
  const r = useResource<{ items: RecordData[]; total: number }>(
    `/sites/${siteId}/${kind}?limit=25&page=${page}&q=${encodeURIComponent(search)}`,
  );
  const updatingOptions = q !== search || r.loading || r.refreshing;
  const eligible = (r.data?.items || []).filter((row) =>
    kind === "assets"
      ? row.status !== "retired"
      : (includeUnassigned || row.assignee_id) &&
        !["completed", "cancelled"].includes(row.status),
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
          required={required}
          value={selected?.id || ""}
          disabled={updatingOptions}
          onChange={(e) => {
            const next =
              options.find((row) => row.id === e.target.value) || null;
            setSelected(next);
            onChange?.(next);
          }}
        >
          <option value="">Choose {label.toLowerCase()}</option>
          {options.map((row) => (
            <option key={row.id} value={row.id}>
              {kind === "assets"
                ? `${row.tag} — ${row.name}`
                : `${row.title} — ${row.assignee || "Unassigned"}`}
            </option>
          ))}
        </select>
      </label>
      {r.loading && <p role="status">Loading options…</p>}
      {!r.loading && updatingOptions && (
        <p className="subtle">Updating options…</p>
      )}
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
