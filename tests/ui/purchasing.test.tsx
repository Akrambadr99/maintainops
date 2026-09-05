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
