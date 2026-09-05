import { api, useResource, type RecordData } from "../lib/api";
import {
  Panel,
  State,
  Form,
  Field,
  Select,
  str,
  num,
  Badge,
  Empty,
} from "../components/ui";
export function Purchasing({
  siteId,
  user,
}: {
  siteId: string;
  user: RecordData;
}) {
  const r = useResource<RecordData[]>(`/sites/${siteId}/purchases`),
    parts = useResource<RecordData[]>(`/sites/${siteId}/parts`),
    suppliers = useResource<RecordData[]>("/suppliers");
  const canManage = ["admin", "manager"].includes(user.role);
  return (
    <>
      <Panel title="Purchase requests">
        <State {...r}>
          {r.data && (
            <>
              <Empty items={r.data} />
              {r.data.map((p) => (
                <article key={p.id}>
                  <h3>
                    {p.supplier} <Badge value={p.status} />
                  </h3>
                  <p>Requested by {p.requester}</p>
                  <table>
                    <thead>
                      <tr>
                        <th>Part</th>
                        <th>Ordered</th>
                        <th>Received</th>
                        <th>Unit cost</th>
                      </tr>
                    </thead>
                    <tbody>
                      {p.lines.map((l: RecordData) => (
                        <tr key={l.id}>
                          <td>{l.part}</td>
                          <td>{l.quantity}</td>
                          <td>{l.received}</td>
                          <td>{(l.unit_cost / 100).toFixed(2)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {p.approvals.map((a: RecordData) => (
                    <p key={a.id}>
                      {a.actor}: {a.decision} — {a.note}
                    </p>
                  ))}
                  {canManage &&
                    (p.status === "draft" ||
                      (p.status === "submitted" &&
                        p.requested_by !== user.id)) && (
                      <Form
                        key={p.version}
                        label={
                          p.status === "draft"
                            ? "Submit for approval"
                            : "Record decision"
                        }
                        onSave={async (f) => {
                          await api(`/purchases/${p.id}/decision`, "POST", {
                            decision:
                              p.status === "draft"
                                ? "submitted"
                                : str(f, "decision"),
                            version: p.version,
                            note: str(f, "note"),
                          });
                          r.reload();
                        }}
                      >
                        {p.status === "submitted" && (
                          <Select label="Decision" name="decision">
                            <option value="approved">Approve</option>
                            <option value="rejected">Reject</option>
                          </Select>
                        )}
                        <Field label="Decision note" name="note" />
                      </Form>
                    )}
                  {p.status === "submitted" && p.requested_by === user.id && (
                    <p>A different manager must review this request.</p>
                  )}
                  {canManage && p.status === "approved" && (
                    <Form
                      key={p.version}
                      label="Receive stock"
                      onSave={async (f) => {
                        await api(`/purchases/${p.id}/receive`, "POST", {
                          lineId: str(f, "lineId"),
                          quantity: num(f, "quantity"),
                          version: p.version,
                        });
                        r.reload();
                        parts.reload();
                      }}
                    >
                      <Select label="Purchase line" name="lineId">
                        {p.lines
                          .filter((l: RecordData) => l.received < l.quantity)
                          .map((l: RecordData) => (
                            <option key={l.id} value={l.id}>
                              {l.part} ({l.quantity - l.received} outstanding)
                            </option>
                          ))}
                      </Select>
                      <Field
                        label="Receipt quantity"
                        name="quantity"
                        type="number"
                        min="1"
                        value={1}
                      />
                    </Form>
                  )}
                </article>
              ))}
            </>
          )}
        </State>
      </Panel>
      {canManage && (
        <Panel title="Request parts">
          <Form
            label="Create purchase draft"
            onSave={async (f) => {
              await api(`/sites/${siteId}/purchases`, "POST", {
                supplierId: str(f, "supplierId"),
                lines: [
                  {
                    partId: str(f, "partId"),
                    quantity: num(f, "quantity"),
                    unitCost: num(f, "unitCost"),
                  },
                ],
              });
              r.reload();
            }}
          >
            <Select label="Supplier" name="supplierId">
              {suppliers.data?.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
            <Select label="Part to purchase" name="partId">
              {parts.data?.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
            <Field
              label="Order quantity"
              name="quantity"
              type="number"
              min="1"
              value={10}
            />
            <Field
              label="Agreed unit cost (minor currency units)"
              name="unitCost"
              type="number"
              min="0"
              value={1000}
            />
          </Form>
        </Panel>
      )}
    </>
  );
}
