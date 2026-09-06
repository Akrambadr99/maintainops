import { StockControl } from "./StockControl";
import { DataTable } from "../components/DataTable";
import { useState } from "react";
import { api, useResource, type RecordData } from "../lib/api";
import { Panel, State, Form, Field, Select, str, num } from "../components/ui";
export function Parts({
  siteId,
  canManage,
}: {
  siteId: string;
  canManage: boolean;
}) {
  const r = useResource<RecordData[]>(`/sites/${siteId}/parts`);
  const [selected, setSelected] = useState(
      new URLSearchParams(window.location.hash.split("?")[1]).get("record") ||
        "",
    ),
    [query, setQuery] = useState(""),
    [sort, setSort] = useState("sku"),
    [page, setPage] = useState(1);
  const filtered = (r.data || [])
    .filter((p) =>
      `${p.sku} ${p.name}`.toLowerCase().includes(query.toLowerCase()),
    )
    .sort((a, b) =>
      sort === "available"
        ? a.available - b.available || a.id.localeCompare(b.id)
        : String(a[sort]).localeCompare(String(b[sort])) ||
          a.id.localeCompare(b.id),
    );
  const pages = Math.max(1, Math.ceil(filtered.length / 20)),
    currentPage = Math.min(page, pages),
    selectedPart = r.data?.find((p) => p.id === selected);

  return (
    <>
      <Panel title="Parts and stock">
        <State {...r}>
          {r.data && (
            <>
              <label>
                Search parts
                <input
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setPage(1);
                  }}
                />
              </label>
              <label>
                Sort parts
                <select
                  value={sort}
                  onChange={(e) => {
                    setSort(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="sku">SKU</option>
                  <option value="name">Name</option>
                  <option value="available">Available stock</option>
                </select>
              </label>
              <DataTable
                rows={
                  filtered.slice(
                    (currentPage - 1) * 20,
                    currentPage * 20,
                  ) as (RecordData & { id: string })[]
                }
                caption="Parts inventory"
                columns={[
                  {
                    key: "part",
                    label: "Part",
                    render: (p) => (
                      <>
                        <button
                          type="button"
                          className="link"
                          onClick={() => setSelected(p.id)}
                        >
                          {p.name}
                        </button>
                        <small>{p.sku}</small>
                      </>
                    ),
                  },
                  {
                    key: "on_hand",
                    label: "On hand",
                    render: (p) => p.on_hand,
                  },
                  {
                    key: "available",
                    label: "Available",
                    render: (p) => p.available,
                  },
                  {
                    key: "reorder",
                    label: "Reorder at",
                    render: (p) => p.reorder_point,
                  },
                  {
                    key: "health",
                    label: "Stock health",
                    render: (p) =>
                      p.available <= p.reorder_point
                        ? "Reorder needed"
                        : "Sufficient",
                  },
                ]}
              />
              <p role="status">
                {filtered.length} parts / page {currentPage} of {pages}
              </p>
              <button
                type="button"
                disabled={currentPage === 1}
                onClick={() => setPage(currentPage - 1)}
              >
                Previous parts
              </button>
              <button
                type="button"
                disabled={currentPage === pages}
                onClick={() => setPage(currentPage + 1)}
              >
                Next parts
              </button>
            </>
          )}
        </State>
      </Panel>
      {selectedPart && (
        <>
          <StockControl
            key={selected}
            part={selectedPart}
            canManage={canManage}
          />
          <Ledger key={selected} id={selected} />
        </>
      )}
      {canManage && (
        <>
          <Panel title="Adjust stock">
            <Form
              label="Record adjustment"
              onSave={async (f) => {
                await api(`/parts/${str(f, "partId")}/adjust`, "POST", {
                  quantity: num(f, "quantity"),
                  reason: str(f, "reason"),
                });
                r.reload();
                setSelected("");
              }}
            >
              <Select name="partId" label="Part">
                {r.data?.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
              <Field
                label="Quantity change (negative removes stock)"
                name="quantity"
                type="number"
              />
              <Field label="Reason" name="reason" />
            </Form>
          </Panel>
          <Panel title="New catalog part">
            <Form
              label="Create part"
              onSave={async (f) => {
                await api(`/sites/${siteId}/parts`, "POST", {
                  sku: str(f, "sku"),
                  name: str(f, "name"),
                  reorderPoint: num(f, "reorderPoint"),
                  unitCost: num(f, "unitCost"),
                });
                r.reload();
              }}
            >
              <Field label="SKU" name="sku" />
              <Field label="Part name" name="name" />
              <Field
                label="Reorder threshold"
                name="reorderPoint"
                type="number"
                min="0"
                value={5}
              />
              <Field
                label="Unit cost (minor currency units)"
                name="unitCost"
                type="number"
                min="0"
                value={0}
              />
            </Form>
          </Panel>
        </>
      )}
    </>
  );
}
function Ledger({ id }: { id: string }) {
  const r = useResource<RecordData[]>(`/parts/${id}/movements`);
  return (
    <Panel title="Stock movement history">
      <State {...r}>
        {r.data?.map((m) => (
          <p key={m.id}>
            {m.quantity > 0 ? "+" : ""}
            {m.quantity} · {m.reason} · {m.created_at}
            {m.transfer_id && (
              <small>Transfer reference: {m.transfer_id}</small>
            )}
          </p>
        ))}
      </State>
    </Panel>
  );
}
