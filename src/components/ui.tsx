import { useState, type ReactNode, type FormEvent } from "react";
export function State({
  loading,
  error,
  children,
  reload,
  refreshing = false,
}: {
  loading: boolean;
  error: string;
  children: ReactNode;
  reload?: () => void;
  refreshing?: boolean;
}) {
  if (loading) return <p role="status">Loading…</p>;
  if (error)
    return (
      <div role="alert" className="error">
        {error}{" "}
        {reload && (
          <button type="button" onClick={reload}>
            Retry loading
          </button>
        )}
      </div>
    );
  return (
    <>
      {refreshing && <p role="status">Updating…</p>}
      {children}
    </>
  );
}
export function Form({
  onSave,
  children,
  label = "Save",
  disabled = false,
}: {
  onSave: (data: FormData) => Promise<unknown>;
  children: ReactNode;
  label?: string;
  disabled?: boolean;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [success, setSuccess] = useState("");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await onSave(new FormData(form));
      setSuccess("Saved successfully");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit}>
      <fieldset disabled={busy || disabled}>
        {children}
        <button type="submit">{busy ? "Saving…" : label}</button>
      </fieldset>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {success && <p role="status">{success}</p>}
    </form>
  );
}
export function Field({
  label,
  name,
  type = "text",
  value,
  required = true,
  min,
  step,
}: {
  label: string;
  name: string;
  type?: string;
  value?: string | number;
  required?: boolean;
  min?: string;
  step?: string;
}) {
  return (
    <label>
      {label}
      <input
        name={name}
        type={type}
        defaultValue={value}
        required={required}
        min={min}
        step={step}
      />
    </label>
  );
}
export function Select({
  label,
  name,
  children,
  value,
  required = true,
}: {
  label: string;
  name: string;
  children: ReactNode;
  value?: string;
  required?: boolean;
}) {
  return (
    <label>
      {label}
      <select name={name} defaultValue={value} required={required}>
        {children}
      </select>
    </label>
  );
}
export function Panel({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="panel">
      <h2>{title}</h2>
      {children}
    </section>
  );
}
export function Badge({ value }: { value: string }) {
  return <span className={`badge ${value}`}>{value.replaceAll("_", " ")}</span>;
}
export function Action({
  children,
  run,
}: {
  children: ReactNode;
  run: () => Promise<unknown>;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  return (
    <span className="action">
      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError("");
          try {
            await run();
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? "Working…" : children}
      </button>
      {error && (
        <span role="alert" className="error">
          {error}
        </span>
      )}
    </span>
  );
}
export const str = (f: FormData, key: string) => String(f.get(key) || "");
export const num = (f: FormData, key: string) => Number(f.get(key));
export function Empty({ items }: { items: unknown[] }) {
  return items.length ? null : (
    <p className="empty">
      No records yet. Adjust filters or create the first record.
    </p>
  );
}
