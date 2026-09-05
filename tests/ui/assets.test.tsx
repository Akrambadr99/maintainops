import { test, expect, vi } from "vitest";
import { render, screen, waitFor, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AssetDetail } from "../../src/pages/AssetDetail";
import { invalidateResources } from "../../src/lib/api";
import { assetFixture, response, deferred } from "./fixtures";

test("asset editor preserves failed and conflicting drafts, resets explicitly and isolates record identity", async () => {
  let current = { ...assetFixture, history: [], workOrders: [], incidents: [] };
  const save = deferred<Response>();
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string, init: RequestInit) => {
      if (init.method === "PATCH") return save.promise;
      return Promise.resolve(
        response(
          url.includes("/locations")
            ? [{ id: "location-one", name: "Plant room" }]
            : current,
        ),
      );
    }),
  );
  const onSite = vi.fn();
  const view = render(<AssetDetail id="asset-one" canManage onSite={onSite} />);
  await userEvent.click(
    await screen.findByRole("button", { name: "Edit asset" }),
  );
  const name = screen.getByLabelText("Name");
  await userEvent.clear(name);
  await userEvent.type(name, "Local pump");
  await userEvent.click(screen.getByRole("button", { name: "Save asset" }));
  expect(
    screen.getByRole("button", { name: "Close Edit asset" }),
  ).toBeDisabled();
  await act(async () =>
    save.resolve(response({ error: "Save rejected" }, 400)),
  );
  expect(await screen.findByRole("alert")).toHaveTextContent("Save rejected");
  expect(name).toHaveValue("Local pump");
  current = { ...current, name: "Remote pump", version: 2 };
  act(() => invalidateResources());
  await waitFor(() =>
    expect(screen.getByText(/This asset changed while/)).toBeVisible(),
  );
  expect(name).toHaveValue("Local pump");
  expect(screen.getByRole("button", { name: "Save asset" })).toBeDisabled();
  await userEvent.click(
    screen.getByRole("button", { name: "Discard edits and use latest" }),
  );
  expect(name).toHaveValue("Remote pump");
  await userEvent.type(name, " unsaved");
  current = { ...current, id: "asset-two", name: "Other asset" };
  view.rerender(<AssetDetail id="asset-two" canManage onSite={onSite} />);
  await screen.findByRole("heading", { name: "Other asset" });
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});
