import { useState } from "react";
import { Dialog } from "../components/Dialog";
import { useDraft } from "../lib/useDraft";
import { ApiError, invalidateResources } from "../lib/api";
import { RecordPicker } from "../components/RecordPicker";
import { api, useResource, type RecordData } from "../lib/api";
import {
  Panel,
  State,
  Form,
  Field,
  Action,
  str,
  Empty,
  Select,
} from "../components/ui";
export function Schedule({
  siteId,
  canManage,
}: {
  siteId: string;
  canManage: boolean;
}) {
  const r = useResource<RecordData[]>(`/sites/${siteId}/schedule`),
    report = useResource(`/sites/${siteId}/reports`),
    unavailable = useResource<RecordData[]>(`/sites/${siteId}/unavailability`),
    team = useResource<RecordData[]>(`/sites/${siteId}/team`);
  const [editing, setEditing] = useState<string | null>(null);
  return (
    <>
      <Panel title="Technician workload">
        <State {...report}>
          {report.data?.workload.map((t: RecordData) => (
            <p key={t.id}>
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
                    <button type="button" onClick={() => setEditing(b.id)}>
                      Reschedule booking
                    </button>
                  )}
                  {canManage && editing === b.id && (
                    <BookingEditor
                      booking={b}
                      onClose={() => setEditing(null)}
                    />
                  )}
                  {canManage && (
                    <Action
                      run={async () => {
                        await api(`/bookings/${b.id}`, "DELETE", {
                          version: b.version,
                        });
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
      <Panel title="Technician unavailability">
        <p>
          Unavailable periods apply across sites. Move conflicting bookings
          before recording leave or training. Times use your device timezone.
        </p>
        <State {...unavailable}>
          {unavailable.data?.map((a) => (
            <article key={a.id}>
              <strong>{a.technician}</strong>
              <p>
                {new Date(a.starts_at).toLocaleString()} –{" "}
                {new Date(a.ends_at).toLocaleString()} · {a.reason}
              </p>
              {canManage && (
                <Action
                  run={() =>
                    api(`/sites/${siteId}/unavailability/${a.id}`, "DELETE")
                  }
                >
                  Restore availability
                </Action>
              )}
            </article>
          ))}
        </State>
        {canManage && (
          <Form
            label="Record unavailability"
            onSave={(f) =>
              api(`/sites/${siteId}/unavailability`, "POST", {
                technicianId: str(f, "technicianId"),
                startsAt: new Date(str(f, "start")).toISOString(),
                endsAt: new Date(str(f, "end")).toISOString(),
                reason: str(f, "reason"),
              })
            }
          >
            <Select label="Unavailable technician" name="technicianId">
              {team.data
                ?.filter((t) => t.role !== "viewer")
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
            </Select>
            <Field
              label="Unavailable from"
              name="start"
              type="datetime-local"
            />
            <Field label="Unavailable until" name="end" type="datetime-local" />
            <Field label="Operational reason" name="reason" />
          </Form>
        )}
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
            <RecordPicker
              siteId={siteId}
              kind="work-orders"
              name="orderId"
              label="Assigned work order"
            />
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

function localInput(iso: string) {
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}
function BookingEditor({
  booking,
  onClose,
}: {
  booking: RecordData;
  onClose: () => void;
}) {
  const draft = useDraft(
    { start: localInput(booking.starts_at), end: localInput(booking.ends_at) },
    booking.version,
  );
  const [busy, setBusy] = useState(false);
  return (
    <Dialog
      title="Reschedule booking"
      dirty={draft.dirty}
      busy={busy}
      onClose={onClose}
    >
      <p>
        {booking.title} · {booking.technician}. Rescheduling changes the
        booking, not the work due date.
      </p>
      {draft.conflict && (
        <p role="alert">
          The booking changed. Your times are preserved; load the latest booking
          before retrying.
        </p>
      )}
      <Form
        disabled={draft.conflict}
        label="Save booking times"
        onSave={async () => {
          setBusy(true);
          try {
            await api(`/bookings/${booking.id}`, "PATCH", {
              startsAt: new Date(draft.values.start).toISOString(),
              endsAt: new Date(draft.values.end).toISOString(),
              version: draft.baseVersion,
            });
            onClose();
          } catch (e) {
            if (e instanceof ApiError && e.code === "STALE_VERSION")
              invalidateResources();
            throw e;
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          Rescheduled start
          <input
            required
            type="datetime-local"
            value={draft.values.start}
            onChange={(e) =>
              draft.update((v) => ({ ...v, start: e.target.value }))
            }
          />
        </label>
        <label>
          Rescheduled end
          <input
            required
            type="datetime-local"
            value={draft.values.end}
            onChange={(e) =>
              draft.update((v) => ({ ...v, end: e.target.value }))
            }
          />
        </label>
      </Form>
      <button disabled={busy} type="button" onClick={draft.reset}>
        Discard times and use latest
      </button>
    </Dialog>
  );
}
