import { useResource, type RecordData } from "../lib/api";
import { Panel, State, Empty, Badge } from "../components/ui";
export function Reports({ siteId }: { siteId: string }) {
  const r = useResource(`/sites/${siteId}/reports`);
  return (
    <State {...r}>
      {r.data && (
        <>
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
                <strong>{p.name}</strong> · {p.available} available / reorder at{" "}
                {p.reorder_point}
              </p>
            ))}
            <a href="#purchases">Create a purchase request</a>
          </Panel>
          <Panel title="Parts consumed by completed maintenance">
            <Empty items={r.data.consumption} />
            {r.data.consumption.map((p: RecordData) => (
              <p key={p.name}>
                {p.name}: {p.consumed}
              </p>
            ))}
          </Panel>
        </>
      )}
    </State>
  );
}
