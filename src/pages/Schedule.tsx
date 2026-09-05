import { api, useResource, type RecordData } from "../lib/api";
import {
  Panel,
  State,
  Form,
  Field,
  Select,
  Action,
  str,
  Empty,
} from "../components/ui";
export function Schedule({
  siteId,
  canManage,
}: {
  siteId: string;
  canManage: boolean;
}) {
  const r = useResource<RecordData[]>(`/sites/${siteId}/schedule`),
    orders = useResource(`/sites/${siteId}/work-orders?limit=100`),
    report = useResource(`/sites/${siteId}/reports`);
  return (
    <>
      <Panel title="Technician workload">
        <State {...report}>
          {report.data?.workload.map((t: RecordData) => (
            <p key={t.name}>
              <strong>{t.name}</strong> · {t.orders} open assignments ·{" "}
              {t.hours} estimated hours
            </p>
          ))}
        </State>
      </Panel>
      <Panel title="Scheduled work">
        <p>
          Times below use your device timezone. Overlap checks apply across
          sites.
        </p>
        <State {...r}>
          {r.data && (
            <>
              <Empty items={r.data} />
              {r.data.map((b) => (
                <article key={b.id}>
                  <h3>
                    <a href={`#work-order/${b.work_order_id}`}>{b.title}</a>
                  </h3>
                  <p>
                    {b.technician} · {new Date(b.starts_at).toLocaleString()} –{" "}
                    {new Date(b.ends_at).toLocaleString()}
                  </p>
                  {canManage && (
                    <Action
                      run={async () => {
                        await api(`/bookings/${b.id}`, "DELETE");
                        r.reload();
                      }}
                    >
                      Remove booking
                    </Action>
                  )}
                </article>
              ))}
            </>
          )}
        </State>
      </Panel>
      {canManage && (
        <Panel title="Schedule assigned work">
          <Form
            label="Book technician"
            onSave={async (f) => {
              await api(`/work-orders/${str(f, "orderId")}/bookings`, "POST", {
                startsAt: new Date(str(f, "start")).toISOString(),
                endsAt: new Date(str(f, "end")).toISOString(),
              });
              r.reload();
            }}
          >
            <Select label="Assigned work order" name="orderId">
              {orders.data?.items
                .filter(
                  (w: RecordData) =>
                    w.assignee_id &&
                    !["completed", "cancelled"].includes(w.status),
                )
                .map((w: RecordData) => (
                  <option key={w.id} value={w.id}>
                    {w.title} — {w.assignee}
                  </option>
                ))}
            </Select>
            <Field
              label="Start (device local time)"
              name="start"
              type="datetime-local"
            />
            <Field
              label="End (device local time)"
              name="end"
              type="datetime-local"
            />
          </Form>
        </Panel>
      )}
    </>
  );
}
