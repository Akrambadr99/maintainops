import { test, expect, vi } from "vitest";
import { render, screen, within, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PurchaseEditor } from "../../src/pages/PurchaseEditor";
import { response, deferred } from "./fixtures";

test("purchase line identity survives removal and failed saves preserve the multi-line draft", async () => {
  const pending = deferred<Response>();
  const fetcher = vi.fn((url: string, init: RequestInit) => {
    if (init.method === "POST") return pending.promise;
    return Promise.resolve(
      response(
        url.includes("/parts")
          ? [
              { id: "p1", name: "Filter", unit_cost: 120 },
              { id: "p2", name: "Belt", unit_cost: 240 },
            ]
          : url.includes("/suppliers")
            ? [{ id: "s1", name: "Supplier" }]
            : { items: [], total: 0 },
      ),
    );
  });
  vi.stubGlobal("fetch", fetcher);
  render(<PurchaseEditor siteId="site" onSaved={vi.fn()} />);
  await screen.findByRole("option", { name: "Filter" });
  await userEvent.click(
    screen.getByRole("button", { name: "Add purchase line" }),
  );
  const second = within(screen.getByRole("group", { name: "Purchase line 2" }));
  await userEvent.selectOptions(
    second.getByRole("combobox", { name: "Part to purchase" }),
    "p2",
  );
  expect(
    second.getByLabelText("Agreed unit cost (minor currency units)"),
  ).toHaveValue(240);
  await userEvent.clear(second.getByLabelText("Order quantity"));
  await userEvent.type(second.getByLabelText("Order quantity"), "7");
  await userEvent.click(screen.getByRole("button", { name: "Remove line 1" }));
  expect(screen.getByLabelText("Order quantity")).toHaveValue(7);
  expect(
    screen.getByRole("combobox", { name: "Part to purchase" }),
  ).toHaveValue("p2");
  await userEvent.click(
    screen.getByRole("button", { name: "Create purchase draft" }),
  );
  expect(screen.getByRole("button", { name: "Saving…" })).toBeDisabled();
  await act(async () =>
    pending.resolve(response({ error: "Conflict with server policy" }, 409)),
  );
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Conflict with server policy",
  );
  expect(screen.getByLabelText("Order quantity")).toHaveValue(7);
  const request = fetcher.mock.calls.find((call) => call[1].method === "POST");
  expect(JSON.parse(request![1].body as string).lines).toEqual([
    expect.objectContaining({ partId: "p2", quantity: 7, unitCost: 240 }),
  ]);
});

test("purchase decisions remain disabled until the edited revision refresh completes", async () => {
  const { Purchasing } = await import("../../src/pages/Purchasing");
  const initial = {
    id: "po",
    supplier_id: "s1",
    supplier: "Supplier",
    requested_by: "admin",
    requester: "Admin",
    status: "draft",
    version: 1,
    lines: [
      {
        id: "line",
        part_id: "p1",
        part: "Filter",
        quantity: 1,
        received: 0,
        unit_cost: 120,
      },
    ],
    approvals: [],
  };
  const refreshed = deferred<Response>();
  let edited = false;
  const fetcher = vi.fn((url: string, init: RequestInit) => {
    if (init.method === "PATCH") {
      edited = true;
      return Promise.resolve(response({ ok: true }));
    }
    if (url.endsWith("/purchases"))
      return edited ? refreshed.promise : Promise.resolve(response([initial]));
    return Promise.resolve(
      response(
        url.includes("/parts")
          ? [{ id: "p1", name: "Filter", unit_cost: 120 }]
          : url.includes("/suppliers")
            ? [{ id: "s1", name: "Supplier" }]
            : { items: [], total: 0 },
      ),
    );
  });
  vi.stubGlobal("fetch", fetcher);
  render(<Purchasing siteId="site" user={{ id: "admin", role: "admin" }} />);
  await userEvent.click(
    await screen.findByRole("button", { name: "Edit purchase draft" }),
  );
  await userEvent.click(
    screen.getByRole("button", { name: "Save purchase changes" }),
  );
  expect(
    screen.getByRole("button", { name: "Submit for approval" }),
  ).toBeDisabled();
  expect(screen.getByLabelText("Decision note")).toBeDisabled();
  await act(async () =>
    refreshed.resolve(response([{ ...initial, version: 2 }])),
  );
  expect(
    screen.getByRole("button", { name: "Submit for approval" }),
  ).toBeEnabled();
  expect(screen.getByLabelText("Decision note")).toBeEnabled();
});
