import { useState } from "react";
import { api, useResource, type RecordData } from "../lib/api";
import {
  Panel,
  State,
  Form,
  Field,
  Select,
  str,
  num,
  Empty,
} from "../components/ui";
export function Parts({
  siteId,
  canManage,
}: {
  siteId: string;
  canManage: boolean;
}) {
  const r = useResource<RecordData[]>(`/sites/${siteId}/parts`);
  const [selected, setSelected] = useState("");
  return (
    <>
      <Panel title="Parts and stock">
        <State {...r}>
          {r.data && (
            <>
              <table>
                <thead>
                  <tr>
                    <th>Part</th>
                    <th>On hand</th>
                    <th>Available</th>
                    <th>Reorder at</th>
                    <th>Stock health</th>
                  </tr>
                </thead>
                <tbody>
                  {r.data.map((p) => (
                    <tr key={p.id}>
                      <td>
                        <button
                          className="link"
                          onClick={() => setSelected(p.id)}
                        >
                          {p.name}
                        </button>
                        <small>{p.sku}</small>
                      </td>
                      <td>{p.on_hand}</td>
                      <td>{p.available}</td>
                      <td>{p.reorder_point}</td>
                      <td>
                        {p.available <= p.reorder_point
                          ? "Reorder needed"
                          : "Sufficient"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <Empty items={r.data} />
            </>
          )}
        </State>
      </Panel>
      {selected && <Ledger key={selected} id={selected} />}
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
          </p>
        ))}
      </State>
    </Panel>
  );
}
