import { useState } from "react";
const equal = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);
export function useDraft<T extends object>(record: T, revision: number) {
  const [draft, setDraft] = useState({ base: record, value: record, revision });
  const dirty = !equal(draft.base, draft.value);
  const values = dirty || revision <= draft.revision ? draft.value : record;
  const baseVersion = dirty
    ? draft.revision
    : Math.max(draft.revision, revision);
  function update(updater: (current: T) => T) {
    setDraft((current) => {
      const changed = !equal(current.base, current.value);
      const base =
        changed || current.revision >= revision ? current.base : record;
      const value =
        changed || current.revision >= revision ? current.value : record;
      return {
        base,
        value: updater(value),
        revision: changed
          ? current.revision
          : Math.max(current.revision, revision),
      };
    });
  }
  return {
    values,
    dirty,
    baseVersion,
    conflict: dirty && revision > draft.revision,
    update,
    reset: () => setDraft({ base: record, value: record, revision }),
    accept: (value: T, nextRevision: number) =>
      setDraft({ base: value, value, revision: nextRevision }),
  };
}
