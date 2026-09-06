import { useState } from "react";
import { useResource, type RecordData } from "../lib/api";
import { Panel, State, Empty, Badge } from "../components/ui";
export function Reports({ siteId }: { siteId: string }) {
  const [period, setPeriod] = useState({ from: "", to: "" });
  const r = useResource(
    `/sites/${siteId}/reports?${new URLSearchParams(Object.fromEntries(Object.entries(period).filter(([, value]) => value)))}`,
  );
  return (
    <>
      <Panel title="Activity period">
        {" "}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            setPeriod({
              from: String(f.get("from") || ""),
              to: String(f.get("to") || ""),
            });
          }}
        >
          <label>
            Activity from
            <input name="from" type="date" defaultValue={period.from} />
          </label>
          <label>
            Activity through
            <input name="to" type="date" defaultValue={period.to} />
          </label>
          <button type="submit">Apply activity period</button>
        </form>
      </Panel>
      <State {...r}>
        {r.data && (
          <>
            <Panel title="Recorded activity period">
              <p>
                Activity dates use UTC and include both endpoints. Current-state
                counts below are live; overdue means unfinished work due before{" "}
                {r.data.period.snapshotDate} in {r.data.period.siteTimezone}.
              </p>
              <dl>
                <dt>Completed work in period</dt>
                <dd>{r.data.activity.completed}</dd>
                <dt>Recorded labor minutes (excluding voided entries)</dt>
                <dd>{r.data.activity.laborMinutes}</dd>
                <dt>Captured parts valuation (minor units)</dt>
                <dd>{r.data.activity.partsValue}</dd>
                <dt>Consumption movements without recorded valuation</dt>
                <dd>{r.data.activity.unvaluedMovements}</dd>
                <dt>Recorded downtime minutes in period</dt>
                <dd>{r.data.activity.recordedDowntimeMinutes}</dd>
                <dt>Resolved downtime incidents overlapping period</dt>
                <dd>{r.data.activity.downtimeIncidents}</dd>
              </dl>
              <p>
                Parts valuation uses catalog values captured at consumption, not
                invoice totals. Historical missing values remain unknown. Labor
                rates, taxes and total maintenance cost are not inferred.
                Downtime is reported only when an incident records both its
                start and end; time is apportioned to the selected UTC period.
              </p>
            </Panel>
            <div className="metrics">
              <div>
                <span>Overdue work orders</span>
                <strong>{r.data.overdue}</strong>
              </div>
              <div>
                <span>Parts at reorder threshold</span>
                <strong>{r.data.lowStock.length}</strong>
              </div>
              <div>
                <span>Total work orders</span>
                <strong>
                  {r.data.work.reduce(
                    (n: number, w: RecordData) => n + w.count,
                    0,
                  )}
                </strong>
              </div>
            </div>
            <Panel title="Maintenance overview">
              <div className="status-grid">
                {r.data.work.map((w: RecordData) => (
                  <a key={w.status} href={`#work-orders?status=${w.status}`}>
                    <Badge value={w.status} />
                    <strong>{w.count}</strong>
                  </a>
                ))}
              </div>
            </Panel>
            <Panel title="Reorder attention">
              <Empty items={r.data.lowStock} />
              {r.data.lowStock.map((p: RecordData) => (
                <p key={p.id}>
                  <strong>{p.name}</strong> · {p.available} available / reorder
                  at {p.reorder_point}
                </p>
              ))}
              <a href="#purchases">Create a purchase request</a>
            </Panel>
            <Panel title="Parts consumed by completed maintenance">
              <Empty items={r.data.consumption} />
              {r.data.consumption.map((p: RecordData) => (
                <p key={p.id}>
                  {p.name}: {p.consumed}
                </p>
              ))}
            </Panel>
          </>
        )}
      </State>
    </>
  );
}
