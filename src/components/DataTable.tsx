import { useEffect, useState, useRef, type ReactNode } from "react";
export type Column<T> = {
  key: string;
  label: string;
  render: (row: T) => ReactNode;
};
export function DataTable<T extends { id: string }>({
  rows,
  columns,
  caption,
  selected,
  onSelection,
}: {
  rows: T[];
  columns: Column<T>[];
  caption: string;
  selected?: ReadonlySet<string>;
  onSelection?: (ids: Set<string>) => void;
}) {
  const region = useRef<HTMLDivElement>(null);
  const [overflow, setOverflow] = useState(false);
  useEffect(() => {
    const node = region.current;
    if (!node) return;
    const measure = () => setOverflow(node.scrollWidth > node.clientWidth);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    const table = node.querySelector("table");
    if (table) observer.observe(table);
    return () => observer.disconnect();
  }, []);
  const all = rows.length > 0 && rows.every((row) => selected?.has(row.id));
  const some = rows.some((row) => selected?.has(row.id));
  const checkbox = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (checkbox.current) checkbox.current.indeterminate = some && !all;
  }, [some, all]);
  const togglePage = () => {
    const next = new Set(selected);
    for (const row of rows) {
      if (all) next.delete(row.id);
      else next.add(row.id);
    }
    onSelection?.(next);
  };
  return (
    <div
      className="table-scroll"
      role="region"
      aria-label={caption + " table area"}
      ref={region}
      tabIndex={overflow ? 0 : undefined}
      data-overflow={overflow}
    >
      <table>
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            {onSelection && (
              <th scope="col">
                <input
                  type="checkbox"
                  aria-label={`Select visible ${caption}`}
                  ref={checkbox}
                  checked={all}
                  disabled={!rows.length}
                  onChange={togglePage}
                />
              </th>
            )}
            {columns.map((col) => (
              <th key={col.key} scope="col">
                {col.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              {onSelection && (
                <td>
                  <input
                    type="checkbox"
                    aria-label={`Select ${row.id}`}
                    checked={selected?.has(row.id) || false}
                    onChange={() => {
                      const next = new Set(selected);
                      if (next.has(row.id)) next.delete(row.id);
                      else next.add(row.id);
                      onSelection(next);
                    }}
                  />
                </td>
              )}
              {columns.map((col) => (
                <td key={col.key}>{col.render(row)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && (
        <p className="empty">No matching {caption.toLowerCase()}.</p>
      )}
    </div>
  );
}
