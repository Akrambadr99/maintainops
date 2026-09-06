import { test, expect, vi } from "vitest";
import {
  act,
  renderHook,
  waitFor,
  render,
  screen,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  api,
  useResource,
  ApiError,
  invalidateResources,
} from "../../src/lib/api";
import { useDraft } from "../../src/lib/useDraft";
import { useDebouncedValue } from "../../src/lib/useDebouncedValue";
import { DataTable } from "../../src/components/DataTable";
import { deferred, response } from "./fixtures";
test("late success and late failure cannot replace a newer resource", async () => {
  const first = deferred<Response>(),
    second = deferred<Response>();
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise),
  );
  const view = renderHook(({ path }) => useResource<{ name: string }>(path), {
    initialProps: { path: "/first" },
  });
  view.rerender({ path: "/second" });
  await act(async () => second.resolve(response({ name: "Current" })));
  await waitFor(() => expect(view.result.current.data?.name).toBe("Current"));
  await act(async () => first.resolve(response({ name: "Stale" })));
  expect(view.result.current.data?.name).toBe("Current");
});
test("debounced values wait for a pause before changing the active query", () => {
  vi.useFakeTimers();
  try {
    const view = renderHook(({ value }) => useDebouncedValue(value, 250), {
      initialProps: { value: "pump" },
    });
    view.rerender({ value: "pump seal" });
    expect(view.result.current).toBe("pump");
    act(() => vi.advanceTimersByTime(250));
    expect(view.result.current).toBe("pump seal");
  } finally {
    vi.useRealTimers();
  }
});
test("resources share a short-lived response and reload after invalidation", async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(response({ count: 1 }))
    .mockResolvedValueOnce(response({ count: 2 }));
  vi.stubGlobal("fetch", fetcher);
  const first = renderHook(() => useResource<{ count: number }>("/shared"));
  const second = renderHook(() => useResource<{ count: number }>("/shared"));
  await waitFor(() => expect(first.result.current.data?.count).toBe(1));
  await waitFor(() => expect(second.result.current.data?.count).toBe(1));
  expect(fetcher).toHaveBeenCalledTimes(1);
  act(() => invalidateResources());
  await waitFor(() => expect(first.result.current.data?.count).toBe(2));
  await waitFor(() => expect(second.result.current.data?.count).toBe(2));
  expect(fetcher).toHaveBeenCalledTimes(2);
});
test("mutation invalidates visible resources and preserves structured errors", async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(response({ count: 1 }))
    .mockResolvedValueOnce(response({ ok: true }))
    .mockResolvedValueOnce(response({ count: 2 }));
  vi.stubGlobal("fetch", fetcher);
  const view = renderHook(() => useResource<{ count: number }>("/counts"));
  await waitFor(() => expect(view.result.current.data?.count).toBe(1));
  await act(async () => {
    await api("/change", "POST", {});
  });
  await waitFor(() => expect(view.result.current.data?.count).toBe(2));
  fetcher.mockResolvedValueOnce(
    response({ error: "Changed by another user", code: "STALE_VERSION" }, 409),
  );
  await expect(api("/change", "POST", {})).rejects.toMatchObject({
    status: 409,
    code: "STALE_VERSION",
  });
  expect(new ApiError("Denied", 403)).toBeInstanceOf(Error);
});
test("draft adopts clean refreshes but preserves edits across conflicting refreshes", () => {
  const view = renderHook(({ record, version }) => useDraft(record, version), {
    initialProps: { record: { name: "One" }, version: 1 },
  });
  view.rerender({ record: { name: "Two" }, version: 2 });
  expect(view.result.current.values.name).toBe("Two");
  act(() => view.result.current.update((v) => ({ ...v, name: "My edit" })));
  view.rerender({ record: { name: "Remote" }, version: 3 });
  expect(view.result.current.conflict).toBe(true);
  expect(view.result.current.values.name).toBe("My edit");
  expect(view.result.current.baseVersion).toBe(2);
  act(() => view.result.current.reset());
  expect(view.result.current.values.name).toBe("Remote");
  expect(view.result.current.dirty).toBe(false);
});
test("table selection changes only visible IDs and labels all controls", async () => {
  const change = vi.fn();
  render(
    <DataTable
      caption="Parts"
      rows={[
        { id: "a", name: "A" },
        { id: "b", name: "B" },
      ]}
      columns={[{ key: "name", label: "Name", render: (r) => r.name }]}
      selected={new Set(["off-page", "a"])}
      onSelection={change}
    />,
  );
  await userEvent.click(
    screen.getByRole("checkbox", { name: "Select visible Parts" }),
  );
  expect(change).toHaveBeenCalledWith(new Set(["off-page", "a", "b"]));
});

test("accepted revisions stay visible while a delayed resource catches up", () => {
  const view = renderHook(({ record, version }) => useDraft(record, version), {
    initialProps: { record: { name: "Before" }, version: 1 },
  });
  act(() => view.result.current.accept({ name: "Saved" }, 2));
  expect(view.result.current.values.name).toBe("Saved");
  act(() => view.result.current.update((v) => ({ ...v, name: "Next edit" })));
  expect(view.result.current.baseVersion).toBe(2);
  expect(view.result.current.conflict).toBe(false);
  view.rerender({ record: { name: "Saved" }, version: 2 });
  expect(view.result.current.values.name).toBe("Next edit");
});
