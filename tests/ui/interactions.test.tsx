import { useState } from "react";
import { test, expect, vi } from "vitest";
import { render, screen, act, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Dialog } from "../../src/components/Dialog";
import { Action, Form, Field, State } from "../../src/components/ui";
import { WorkDetail } from "../../src/pages/WorkDetail";
import { deferred, response, actorFixture } from "./fixtures";
test("failed forms retain entered text and block repeated submissions while pending", async () => {
  const request = deferred<unknown>();
  const save = vi.fn(() => request.promise);
  render(
    <Form label="Save profile" onSave={save}>
      <Field name="name" label="Name" />
    </Form>,
  );
  await userEvent.type(screen.getByLabelText("Name"), "Keep my draft");
  await userEvent.click(screen.getByRole("button", { name: "Save profile" }));
  expect(screen.getByRole("button", { name: "Saving…" })).toBeDisabled();
  expect(save).toHaveBeenCalledTimes(1);
  await act(async () => request.reject(new Error("Permission changed")));
  expect(screen.getByRole("alert")).toHaveTextContent("Permission changed");
  expect(screen.getByLabelText("Name")).toHaveValue("Keep my draft");
});
test("an action inside a form does not submit the surrounding draft", async () => {
  const save = vi.fn(),
    run = vi.fn().mockResolvedValue(undefined);
  render(
    <Form label="Save profile" onSave={save}>
      <Field name="name" label="Name" />
      <Action run={run}>Refresh preview</Action>
    </Form>,
  );
  await userEvent.click(screen.getByRole("button", { name: "Refresh preview" }));
  expect(run).toHaveBeenCalledTimes(1);
  expect(save).not.toHaveBeenCalled();
});
test("retained data announces when a shared resource is updating", () => {
  render(
    <State loading={false} error="" refreshing>
      <p>Current records</p>
    </State>,
  );
  expect(screen.getByRole("status")).toHaveTextContent("Updating…");
  expect(screen.getByText("Current records")).toBeVisible();
});
test("dialog protects dirty content and restores its trigger on close", async () => {
  function Example() {
    const [open, setOpen] = useState(false);
    return (
      <>
        <button onClick={() => setOpen(true)}>Edit record</button>
        {open && (
          <Dialog title="Record editor" dirty onClose={() => setOpen(false)}>
            <p>Unsaved record</p>
          </Dialog>
        )}
      </>
    );
  }
  const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
  render(<Example />);
  await userEvent.click(screen.getByRole("button", { name: "Edit record" }));
  expect(screen.getByRole("dialog")).toHaveAccessibleName("Record editor");
  await userEvent.click(
    screen.getByRole("button", { name: "Close Record editor" }),
  );
  expect(screen.getByRole("dialog")).toBeVisible();
  confirm.mockReturnValue(true);
  await userEvent.click(
    screen.getByRole("button", { name: "Close Record editor" }),
  );
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Edit record" })).toHaveFocus();
});
test("a work detail screen can be tested directly under viewer permissions", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) =>
      Promise.resolve(
        response(
          url.includes("/work-orders/")
            ? {
                id: "work-one",
                site_id: "site-one",
                asset_id: "asset-one",
                title: "Pump service",
                asset: "Cooling pump",
                status: "open",
                priority: "normal",
                due_date: "2026-09-10",
                assignee_id: "technician",
                version: 1,
                checklist: [],
                reservations: [],
                comments: [],
              }
            : [],
        ),
      ),
    ),
  );
  render(
    <WorkDetail
      id="work-one"
      user={{ ...actorFixture, role: "viewer" }}
      onSite={vi.fn()}
    />,
  );
  await waitFor(() =>
    expect(screen.getByRole("heading", { name: "Pump service" })).toBeVisible(),
  );
  expect(
    screen.queryByRole("button", { name: "Reserve parts" }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Update status" }),
  ).not.toBeInTheDocument();
});
