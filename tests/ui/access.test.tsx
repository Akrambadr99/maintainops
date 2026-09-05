import { test, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AccessEditor } from "../../src/pages/AccessEditor";
import { response } from "./fixtures";
test("access editor retains failed and conflicting membership drafts and resets explicitly", async () => {
  const user = {
      id: "u",
      name: "Alex",
      role: "viewer",
      active: 1,
      siteIds: ["a"],
      version: 1,
    },
    sites = [
      { id: "a", name: "Plant A" },
      { id: "b", name: "Plant B" },
    ],
    close = vi.fn();
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => response({ error: "Reassign open work" }, 409)),
  );
  const v = render(<AccessEditor user={user} sites={sites} onClose={close} />);
  await userEvent.click(screen.getByLabelText("Plant B"));
  await userEvent.click(screen.getByRole("button", { name: "Save access" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Reassign open work",
  );
  expect(screen.getByLabelText("Plant B")).toBeChecked();
  expect(close).not.toHaveBeenCalled();
  v.rerender(
    <AccessEditor
      user={{ ...user, version: 2, role: "technician" }}
      sites={sites}
      onClose={close}
    />,
  );
  expect(screen.getByRole("button", { name: "Save access" })).toBeDisabled();
  expect(screen.getByLabelText("Access role")).toHaveValue("viewer");
  await userEvent.click(
    screen.getByRole("button", {
      name: "Discard edits and load latest access",
    }),
  );
  expect(screen.getByLabelText("Access role")).toHaveValue("technician");
  expect(screen.getByLabelText("Plant B")).not.toBeChecked();
});
