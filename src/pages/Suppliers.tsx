import { useState } from "react";
import { SupplierEditor } from "./SupplierEditor";
import { api, useResource, type RecordData } from "../lib/api";
import { Panel, State, Form, Field, str, num, Empty } from "../components/ui";
export function Suppliers({ canManage }: { canManage: boolean }) {
  const r = useResource<RecordData[]>("/suppliers"),
    [editing, setEditing] = useState<string | null>(null),
    [history, setHistory] = useState<string | null>(null);
  return (
    <>
      <Panel title="Supplier directory">
        <State {...r}>
          {r.data && (
            <>
              <Empty items={r.data} />
              {r.data.map((s) => (
                <article key={s.id}>
                  <h3>{s.name}</h3>
                  <p>
                    {s.email} · Standard lead time: {s.lead_days} days
                  </p>
                  <p>{s.active ? "Active" : "Archived"}</p>
                  {canManage && (
                    <button type="button" onClick={() => setEditing(s.id)}>
                      Edit {s.name}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setHistory(history === s.id ? null : s.id)}
                  >
                    Supplier change history
                  </button>
                  {history === s.id && <SupplierHistory id={s.id} />}
                  {editing === s.id && (
                    <SupplierEditor
                      key={s.id}
                      supplier={s}
                      onClose={() => setEditing(null)}
                    />
                  )}
                </article>
              ))}
            </>
          )}
        </State>
      </Panel>
      {canManage && (
        <Panel title="Add supplier">
          <Form
            label="Create supplier"
            onSave={async (f) => {
              await api("/suppliers", "POST", {
                name: str(f, "name"),
                email: str(f, "email"),
                leadDays: num(f, "leadDays"),
              });
              r.reload();
            }}
          >
            <Field label="Supplier name" name="name" />
            <Field label="Order email" name="email" type="email" />
            <Field
              label="Lead time in days"
              name="leadDays"
              type="number"
              min="0"
              value={5}
            />
          </Form>
        </Panel>
      )}
    </>
  );
}

function SupplierHistory({ id }: { id: string }) {
  const r = useResource<RecordData[]>(`/suppliers/${id}/history`);
  return (
    <State {...r}>
      {r.data && (
        <>
          <Empty items={r.data} />
          {r.data.map((e) => (
            <p key={e.id}>
              {e.created_at} / {e.actor}: {e.details.previous.name} (
              {e.details.previous.email}, {e.details.previous.leadDays} days,{" "}
              {e.details.previous.active ? "active" : "archived"}) to{" "}
              {e.details.next.name} ({e.details.next.email},{" "}
              {e.details.next.leadDays} days,{" "}
              {e.details.next.active ? "active" : "archived"}).
            </p>
          ))}
        </>
      )}
    </State>
  );
}
