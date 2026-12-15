import { test, expect, type Page } from "@playwright/test";
const password = "Browser-test-password-482";
async function login(page: Page, email: string) {
  await page.goto("/");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Overview", exact: true }),
  ).toBeVisible();
}
async function navigate(page: Page, name: string) {
  await page.getByRole("link", { name, exact: true }).first().click();
}
async function saved(page: Page, button: string) {
  const form = page
    .getByRole("button", { name: button, exact: true })
    .locator("xpath=ancestor::form");
  await form.getByRole("button", { name: button, exact: true }).click();
  await expect(form.getByRole("status")).toHaveText("Saved successfully");
}

test("empty site becomes operational through setup purchasing assignment scheduling and completed maintenance", async ({
  page,
}) => {
  test.setTimeout(90000);
  await login(page, "admin@maintainops.test");
  await navigate(page, "Organization");
  await page
    .getByLabel("Site name", { exact: true })
    .fill("Commissioning depot");
  await saved(page, "Create site");
  await page
    .getByLabel("Operating site")
    .selectOption({ label: "Commissioning depot" });
  await page.getByLabel("New location name").fill("Service bay");
  await saved(page, "Create location");
  await page.getByLabel("New team name").fill("Depot maintenance");
  await saved(page, "Create team");
  for (const [name, email, role] of [
    ["Depot approver", "depot-manager@maintainops.test", "manager"],
    ["Depot mechanic", "depot-tech@maintainops.test", "technician"],
  ]) {
    await page.getByLabel("Full name", { exact: true }).fill(name);
    await page.getByLabel("User email").fill(email);
    await page
      .getByLabel("Initial password (12 or more characters)")
      .fill(password);
    await page
      .getByRole("combobox", { name: "Initial role", exact: true })
      .selectOption(role);
    await saved(page, "Create user");
  }
  await page
    .getByRole("combobox", { name: "Team", exact: true })
    .selectOption({ label: "Depot maintenance" });
  await page
    .getByRole("combobox", { name: "Site member", exact: true })
    .selectOption({ label: "Depot mechanic" });
  await saved(page, "Add team member");
  await navigate(page, "Assets");
  await expect(page.getByText("0 assets", { exact: true })).toBeVisible();
  await page
    .getByLabel("Asset name", { exact: true })
    .fill("Commissioning pump");
  await page.getByLabel("Asset tag").fill("CP-001");
  await page.getByLabel("Category", { exact: true }).fill("Pump");
  await page
    .getByRole("combobox", { name: "Location", exact: true })
    .selectOption({ label: "Service bay" });
  await saved(page, "Create asset");
  await navigate(page, "Parts & stock");
  for (const [sku, name] of [
    ["DEP-FILTER", "Depot filter"],
    ["DEP-SEAL", "Depot seal"],
  ]) {
    await page.getByLabel("SKU", { exact: true }).fill(sku);
    await page.getByLabel("Part name", { exact: true }).fill(name);
    await saved(page, "Create part");
  }
  await navigate(page, "Suppliers");
  await page.getByLabel("Supplier name").fill("Depot supplies");
  await page.getByLabel("Order email").fill("supplies@example.test");
  await saved(page, "Create supplier");
  await page
    .getByRole("button", { name: "Edit Depot supplies", exact: true })
    .click();
  await page.getByLabel("Standard lead days").fill("3");
  await page
    .getByRole("button", { name: "Save supplier", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await navigate(page, "Work orders");
  await expect(page.getByText("0 work orders", { exact: true })).toBeVisible();
  await page.getByLabel("Title", { exact: true }).fill("Commission pump");
  await page
    .getByRole("combobox", { name: "Asset", exact: true })
    .selectOption({ label: "CP-001 — Commissioning pump" });
  await page.getByLabel("Due date").fill("2026-10-10");
  await page
    .getByRole("button", { name: "Create work order", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Commission pump", exact: true }),
  ).toBeVisible();
  const workUrl = page.url();
  await page
    .getByRole("button", { name: "Edit work plan", exact: true })
    .click();
  await page.getByLabel("Planned hours").fill("2");
  await page.getByRole("button", { name: "Save work plan" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await page
    .getByRole("combobox", { name: "Technician", exact: true })
    .selectOption({ label: "Depot mechanic" });
  await saved(page, "Assign technician");
  await page
    .getByRole("combobox", { name: "Required part", exact: true })
    .selectOption({ label: "Depot filter" });
  await page.getByLabel("Required quantity", { exact: true }).fill("2");
  await saved(page, "Set material requirement");
  await expect(
    page.getByRole("table", { name: "Work material requirements" }),
  ).toContainText("Depot filter");
  await page
    .getByRole("combobox", { name: "Part", exact: true })
    .selectOption({ label: "Depot filter (0 available)" });
  await page
    .getByRole("button", { name: "Reserve parts", exact: true })
    .click();
  await expect(page.getByRole("alert")).toHaveText(
    "Insufficient available stock",
  );
  await navigate(page, "Purchasing");
  await page
    .getByRole("combobox", { name: "Supplier", exact: true })
    .selectOption({ label: "Depot supplies" });
  await page
    .getByRole("combobox", { name: "Supported work", exact: true })
    .selectOption({ label: "Commission pump — Depot mechanic" });
  await page.getByLabel("Order quantity", { exact: true }).fill("3");
  await page.getByRole("button", { name: "Add purchase line" }).click();
  const second = page.getByRole("group", {
    name: "Purchase line 2",
    exact: true,
  });
  await second
    .getByRole("combobox", { name: "Part to purchase", exact: true })
    .selectOption({ label: "Depot seal" });
  await second.getByLabel("Order quantity").fill("2");
  await page.getByRole("button", { name: "Create purchase draft" }).click();
  await expect(page.getByText("Purchase draft saved")).toBeVisible();
  await page.getByRole("button", { name: "Edit purchase draft" }).click();
  const approval = page.getByRole("button", { name: "Submit for approval" });
  await expect(approval).toBeDisabled();
  await expect(page.getByLabel("Decision note")).toBeDisabled();
  const edit = page
    .getByRole("button", { name: "Save purchase changes" })
    .locator("xpath=ancestor::form");
  await edit
    .getByRole("group", { name: "Purchase line 1", exact: true })
    .getByLabel("Order quantity")
    .fill("4");
  await edit.getByRole("button", { name: "Save purchase changes" }).click();
  await expect(
    page.getByRole("button", { name: "Save purchase changes" }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Edit purchase draft" }),
  ).toBeEnabled();
  await expect(
    page.getByRole("cell", { name: "4", exact: true }),
  ).toBeVisible();
  await expect(approval).toBeEnabled();
  await page.getByLabel("Decision note").fill("Needed for commissioning");
  await page.getByRole("button", { name: "Submit for approval" }).click();
  await expect(
    page.getByText("A different manager must review this request."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await login(page, "depot-manager@maintainops.test");
  await navigate(page, "Purchasing");
  await page.getByLabel("Decision note").fill("Independent review approved");
  await page.getByRole("button", { name: "Record decision" }).click();
  await expect(
    page.getByRole("button", { name: "Receive stock" }),
  ).toBeVisible();
  await page
    .getByRole("combobox", { name: "Purchase line", exact: true })
    .selectOption({ label: "Depot filter (4 outstanding)" });
  await page.getByLabel("Receipt quantity").fill("2");
  await page.getByRole("button", { name: "Receive stock" }).click();
  await expect(
    page.getByRole("combobox", { name: "Purchase line", exact: true }),
  ).toContainText("Depot filter (2 outstanding)");
  await page
    .getByRole("combobox", { name: "Purchase line", exact: true })
    .selectOption({ label: "Depot seal (2 outstanding)" });
  await page.getByLabel("Receipt quantity").fill("2");
  await page.getByRole("button", { name: "Receive stock" }).click();
  await expect(
    page.getByRole("combobox", { name: "Purchase line", exact: true }),
  ).not.toContainText("Depot seal");
  await page
    .getByRole("combobox", { name: "Return line", exact: true })
    .selectOption({ label: "Depot seal (2 retained)" });
  await page
    .getByLabel("Return reason", { exact: true })
    .fill("Seal damaged in transit, replacement agreed");
  await page
    .getByRole("button", { name: "Return for replacement", exact: true })
    .click();
  await expect(
    page.getByRole("combobox", { name: "Purchase line", exact: true }),
  ).toContainText("Depot seal (1 outstanding)");
  await page
    .getByRole("combobox", { name: "Purchase line", exact: true })
    .selectOption({ label: "Depot seal (1 outstanding)" });
  await page.getByLabel("Receipt quantity").fill("1");
  await page
    .getByRole("button", { name: "Receive stock", exact: true })
    .click();
  await expect(
    page.getByRole("combobox", { name: "Purchase line", exact: true }),
  ).not.toContainText("Depot seal");
  await page.getByText("Receipt and return history", { exact: true }).click();
  await expect(
    page.getByText(/returned 1 Depot seal for replacement/),
  ).toBeVisible();

  await page.goto(workUrl);
  await expect(
    page
      .getByText("No records yet. Adjust filters or create the first record.")
      .first(),
  ).toBeVisible();
  await page
    .getByRole("combobox", { name: "Part", exact: true })
    .selectOption({ label: "Depot filter (2 available)" });
  await page.getByLabel("Quantity", { exact: true }).fill("2");
  await saved(page, "Reserve parts");
  await expect(page.getByText("Depot filter × 2")).toBeVisible();
  await page
    .getByLabel("Reserved quantity for Depot filter", { exact: true })
    .fill("1");
  await saved(page, "Update reservation for Depot filter");
  await page
    .getByLabel("Reserved quantity for Depot filter", { exact: true })
    .fill("2");
  await saved(page, "Update reservation for Depot filter");
  await navigate(page, "Technician schedule");
  await page
    .getByRole("combobox", { name: "Assigned work order", exact: true })
    .selectOption({ label: "Commission pump — Depot mechanic" });
  await page.getByLabel("Start (device local time)").fill("2026-10-10T09:00");
  await page.getByLabel("End (device local time)").fill("2026-10-10T10:00");
  await saved(page, "Book technician");
  await page
    .getByRole("combobox", { name: "Unavailable technician", exact: true })
    .selectOption({ label: "Depot mechanic" });
  await page.getByLabel("Unavailable from").fill("2026-10-11T09:00");
  await page.getByLabel("Unavailable until").fill("2026-10-11T12:00");
  await page.getByLabel("Operational reason").fill("Safety training");
  await saved(page, "Record unavailability");
  await page
    .getByRole("button", { name: "Reschedule booking", exact: true })
    .click();
  await page.getByLabel("Rescheduled start").fill("2026-10-11T09:00");
  await page.getByLabel("Rescheduled end").fill("2026-10-11T10:00");
  await page.getByRole("button", { name: "Save booking times" }).click();
  await expect(page.getByRole("alert")).toHaveText(
    "Technician is unavailable during this period",
  );
  await expect(page.getByLabel("Rescheduled start")).toHaveValue(
    "2026-10-11T09:00",
  );
  await page.getByLabel("Rescheduled start").fill("2026-10-10T11:00");
  await page.getByLabel("Rescheduled end").fill("2026-10-10T12:00");
  await page.getByRole("button", { name: "Save booking times" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.reload();

  await expect(
    page.getByRole("link", { name: "Commission pump", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await login(page, "depot-tech@maintainops.test");
  await navigate(page, "Notifications");
  await expect(page.getByText("Assigned: Commission pump")).toBeVisible();
  await page.goto(workUrl);
  await page.getByLabel("Actual minutes").fill("45");
  await page.getByLabel("Labor note").fill("Installed new filter");
  await page.getByRole("button", { name: "Record labor", exact: true }).click();
  await expect(page.getByText("Labor recorded", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Assign technician" }),
  ).toHaveCount(0);
  await page
    .getByRole("button", { name: "Update status", exact: true })
    .click();
  await expect(page.getByLabel("Next status")).toHaveValue("blocked");
  await page
    .getByRole("button", {
      name: "Complete: Verify equipment is safe to return to service",
    })
    .click();
  await expect(
    page.getByRole("button", {
      name: "Undo: Verify equipment is safe to return to service",
    }),
  ).toBeVisible();
  await page.getByLabel("Next status").selectOption("completed");
  await page
    .getByLabel("Completion note")
    .fill("New filter installed and pump commissioned safely.");
  await page
    .getByRole("button", { name: "Update status", exact: true })
    .click();
  await expect(page.getByText("consumed", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText("completed", { exact: true })).toBeVisible();
  await page
    .getByRole("link", { name: "Commissioning pump", exact: true })
    .click();
  await expect(
    page.getByText("New filter installed and pump commissioned safely."),
  ).toBeVisible();
  await navigate(page, "Technician schedule");
  await expect(
    page.getByRole("link", { name: "Commission pump", exact: true }),
  ).toHaveCount(0);
  await navigate(page, "Parts & stock");
  const stock = page.getByRole("row").filter({
    has: page.getByRole("button", { name: "Depot filter", exact: true }),
  });
  await expect(stock.getByRole("cell").nth(1)).toHaveText("0");
  await expect(stock.getByRole("cell").nth(2)).toHaveText("0");
  await page.getByRole("button", { name: "Depot filter", exact: true }).click();
  await expect(page.getByText(/Maintenance consumption/)).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await login(page, "depot-manager@maintainops.test");
  await navigate(page, "Preventive plans");
  await page
    .getByLabel("Procedure title", { exact: true })
    .fill("Depot pump care");
  await page
    .getByLabel("Procedure steps (one per line)")
    .fill("Isolate pump\nInspect seal");
  await saved(page, "Create procedure");
  await page
    .getByLabel("Plan title", { exact: true })
    .fill("Monthly depot care");
  await page
    .getByRole("combobox", { name: "Asset", exact: true })
    .selectOption({ label: "CP-001 — Commissioning pump" });
  await page
    .getByRole("combobox", { name: "Plan procedure", exact: true })
    .selectOption({ label: "Depot pump care (revision 1)" });
  await page.getByLabel("First due date").fill("2026-12-01");
  await saved(page, "Create plan");
  await page.getByRole("button", { name: "Generate due work" }).click();
  await page.getByRole("link", { name: "Generated work: 2026-12-01" }).click();
  const generatedUrl = page.url();
  await expect(
    page.getByText(/Procedure snapshot: Depot pump care · Revision 1/),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Complete: Inspect seal", exact: true }),
  ).toBeVisible();
  await navigate(page, "Preventive plans");
  await page
    .getByRole("button", { name: "Edit procedure", exact: true })
    .click();
  await page
    .getByLabel("Revised procedure steps")
    .fill("Isolate pump\nMeasure seal wear");
  await page.getByRole("button", { name: "Save procedure revision" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByLabel("Generate through date").fill("2026-12-31");
  await page.getByRole("button", { name: "Generate due work" }).click();
  await page.getByRole("link", { name: "Generated work: 2026-12-31" }).click();
  await expect(
    page.getByRole("button", {
      name: "Complete: Measure seal wear",
      exact: true,
    }),
  ).toBeVisible();
  await page.goto(generatedUrl);
  await expect(
    page.getByRole("button", { name: "Complete: Inspect seal", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", {
      name: "Complete: Measure seal wear",
      exact: true,
    }),
  ).toHaveCount(0);
  await navigate(page, "Incidents");
  await page.getByLabel("Incident title").fill("Depot vibration");
  await page
    .getByRole("combobox", { name: "Asset", exact: true })
    .selectOption({ label: "CP-001 — Commissioning pump" });
  await page.getByLabel("Corrective work due date").fill("2026-10-12");
  await saved(page, "Report incident");
  await page
    .getByLabel("Investigation notes")
    .fill("Vibration traced to loose mounting");
  await saved(page, "Save investigation");
  await page
    .getByRole("link", { name: "Corrective work order", exact: true })
    .click();
  await page.getByLabel("Next status").selectOption("cancelled");
  await page
    .getByRole("button", { name: "Update status", exact: true })
    .click();
  await expect(page.getByText("cancelled", { exact: true })).toBeVisible();
  await navigate(page, "Incidents");
  await page.getByLabel("Replacement due date").fill("2026-10-13");
  await page
    .getByRole("button", { name: "Create replacement corrective work" })
    .click();
  await expect(
    page.getByRole("button", { name: "Create replacement corrective work" }),
  ).toHaveCount(0);
  await page
    .getByRole("link", { name: "Corrective work order", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Update status", exact: true })
    .click();
  await expect(page.getByLabel("Next status")).toHaveValue("blocked");
  await page
    .getByRole("button", {
      name: "Complete: Verify equipment is safe to return to service",
    })
    .click();
  await expect(
    page.getByRole("button", {
      name: "Undo: Verify equipment is safe to return to service",
    }),
  ).toBeVisible();
  await page.getByLabel("Next status").selectOption("completed");
  await page
    .getByLabel("Completion note")
    .fill("Mounting tightened and vibration checked.");
  await page
    .getByRole("button", { name: "Update status", exact: true })
    .click();
  await expect(page.getByText("completed", { exact: true })).toBeVisible();
  await navigate(page, "Incidents");
  await expect(
    page.getByRole("button", { name: "Resolve incident" }),
  ).toBeVisible();
  await page
    .getByLabel("Resolution summary")
    .fill("Loose mounting corrected and verified.");
  await page.getByRole("button", { name: "Resolve incident" }).click();
  await expect(
    page.getByRole("button", { name: "Resolve incident" }),
  ).toHaveCount(0);
  await page.reload();
  await expect(page.getByText(/Resolved by Depot approver/)).toBeVisible();
  await navigate(page, "Meter readings");
  await page
    .getByRole("combobox", { name: "Rule asset", exact: true })
    .selectOption({ label: "CP-001 — Commissioning pump" });
  await page.getByLabel("Follow-up title").fill("Depot 100-hour service");
  await page.getByLabel("Operating-hour threshold").fill("100");
  await saved(page, "Create meter rule");
  await page
    .getByRole("combobox", { name: "Asset", exact: true })
    .selectOption({ label: "CP-001 — Commissioning pump" });
  await page.getByLabel("Operating hours", { exact: true }).fill("100");
  await page
    .getByLabel("Reading time (device local time)")
    .fill("2026-01-01T09:00");
  await saved(page, "Record result");
  await expect(
    page.getByRole("link", { name: "Existing meter follow-up", exact: true }),
  ).toHaveCount(1);
  await page.getByLabel("Operating hours", { exact: true }).fill("110");
  await page
    .getByLabel("Reading time (device local time)")
    .fill("2026-01-02T09:00");
  await saved(page, "Record result");
  await page.reload();
  await expect(
    page.getByRole("link", { name: "Existing meter follow-up", exact: true }),
  ).toHaveCount(1);
  await page
    .getByRole("link", { name: "Existing meter follow-up", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Depot 100-hour service", exact: true }),
  ).toBeVisible();

  await navigate(page, "Inspections");
  await page
    .getByRole("combobox", { name: "Inspection format", exact: true })
    .selectOption("procedure");
  await page
    .getByRole("combobox", { name: "Asset", exact: true })
    .selectOption({ label: "CP-001 — Commissioning pump" });
  await page
    .getByRole("combobox", { name: "Inspection procedure", exact: true })
    .selectOption({ label: "Depot pump care" });
  await page
    .getByRole("combobox", { name: "Finding for Isolate pump", exact: true })
    .selectOption("pass");
  await page
    .getByRole("combobox", {
      name: "Finding for Measure seal wear",
      exact: true,
    })
    .selectOption("fail");
  await page
    .getByLabel("Evidence for Measure seal wear", { exact: true })
    .fill("Seal wear exceeds service tolerance");
  await page
    .getByLabel("Inspection summary", { exact: true })
    .fill("Seal inspection requires follow-up service");
  await page
    .getByLabel("Follow-up work due date", { exact: true })
    .fill("2026-12-20");
  await page
    .getByRole("button", { name: "Submit procedure inspection", exact: true })
    .click();
  await expect(
    page.getByText("Inspection recorded with its procedure revision", {
      exact: true,
    }),
  ).toBeVisible();
  await page
    .getByRole("link", { name: "Corrective work order", exact: true })
    .click();
  await expect(
    page.getByRole("heading", {
      name: "Originating inspection evidence",
      exact: true,
    }),
  ).toBeVisible();
  await expect(page.getByText(/Measure seal wear: fail/)).toBeVisible();
  await page.reload();
  await expect(page.getByText(/Measure seal wear: fail/)).toBeVisible();

  await navigate(page, "Audit history");
  await page
    .getByRole("combobox", { name: "Audit record type", exact: true })
    .selectOption("inspection");
  await page
    .getByRole("link", { name: "Open related record", exact: true })
    .click();
  await expect(
    page.getByRole("link", { name: "Show all records", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("fail: Seal inspection requires follow-up service", {
      exact: true,
    }),
  ).toBeVisible();
  await navigate(page, "Overview");
  await page.getByLabel("Activity from").fill("2026-12-31");
  await page.getByLabel("Activity through").fill("2026-01-01");
  await page.getByRole("button", { name: "Apply activity period" }).click();
  await expect(page.getByRole("alert")).toContainText(
    "Start date must not follow end date",
  );
  await page.getByLabel("Activity from").fill("");
  await page.getByLabel("Activity through").fill("");
  await page.getByRole("button", { name: "Apply activity period" }).click();
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(
    page
      .getByText("Recorded labor minutes (excluding voided entries)")
      .locator("xpath=following-sibling::dd[1]"),
  ).toHaveText("45");
});
