import {
  api,
  ApiError,
  invalidateResources,
  type RecordData,
} from "../lib/api";
import { useDraft } from "../lib/useDraft";
import { DataTable } from "../components/DataTable";
import { Panel, Form, Field, Select, num, str } from "../components/ui";

export function WorkMaterials({
  work,
  parts,
  manager,
  writable,
}: {
  work: RecordData;
  parts: RecordData[];
  manager: boolean;
  writable: boolean;
}) {
  return (
    <Panel title="Material requirements">
      <p>
        Available stock excludes all active reservations. Remaining need is
        required minus this work's reserved or consumed quantity. Receiving does
        not reserve stock. Release excess reservations before reducing a
        requirement; zero removes it.
      </p>
      <DataTable
        caption="Work material requirements"
        rows={work.materials || []}
        columns={[
          { key: "name", label: "Part", render: (m: RecordData) => m.name },
          {
            key: "required",
            label: "Required",
            render: (m: RecordData) => m.required,
          },
          {
            key: "reserved",
            label: "Reserved",
            render: (m: RecordData) => m.reserved,
          },
          {
            key: "available",
            label: "Available",
            render: (m: RecordData) => m.available,
          },
          {
            key: "consumed",
            label: "Consumed",
            render: (m: RecordData) => m.consumed,
          },
          {
            key: "remaining",
            label: "Remaining need",
            render: (m: RecordData) =>
              Math.max(0, m.required - m.reserved - m.consumed),
          },
        ]}
      />
      {writable && (
        <>
          {manager && (
            <Form
              label="Set material requirement"
              onSave={(f) =>
                api(
                  `/work-orders/${work.id}/materials/${str(f, "partId")}`,
                  "PUT",
                  { quantity: num(f, "quantity"), version: work.version },
                )
              }
            >
              <Select label="Required part" name="partId">
                {parts.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
              <Field
                label="Required quantity"
                name="quantity"
                type="number"
                min="0"
                value={1}
              />
            </Form>
          )}
          {(work.materials || []).map((m: RecordData) => (
            <ReservationEditor key={m.part_id} work={work} material={m} />
          ))}
        </>
      )}
      <a href="#purchases">Purchase missing materials</a>
    </Panel>
  );
}

function ReservationEditor({
  work,
  material,
}: {
  work: RecordData;
  material: RecordData;
}) {
  const draft = useDraft(
    { quantity: material.reserved as number },
    work.version,
  );
  return (
    <div>
      {draft.conflict && (
        <p role="alert">
          This work changed. Your reservation draft is preserved. Use the latest
          quantity before retrying.
        </p>
      )}
      <Form
        disabled={draft.conflict}
        label={`Update reservation for ${material.name}`}
        onSave={async () => {
          try {
            await api(
              `/work-orders/${work.id}/materials/${material.part_id}/reservation`,
              "PUT",
              { quantity: draft.values.quantity, version: draft.baseVersion },
            );
            draft.accept(draft.values, draft.baseVersion + 1);
          } catch (e) {
            if (e instanceof ApiError && e.code === "STALE_VERSION")
              invalidateResources();
            throw e;
          }
        }}
      >
        <label>
          Reserved quantity for {material.name}
          <input
            type="number"
            required
            min="0"
            value={draft.values.quantity}
            onChange={(e) =>
              draft.update(() => ({ quantity: Number(e.target.value) }))
            }
          />
        </label>
      </Form>
      {draft.conflict && (
        <button type="button" onClick={draft.reset}>
          Use latest reservation for {material.name}
        </button>
      )}
    </div>
  );
}
