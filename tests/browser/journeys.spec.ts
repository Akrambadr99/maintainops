import { test, expect, type Page } from "@playwright/test";
async function login(page: Page, user = "admin") {
  await page.goto("/");
  await page
    .getByLabel("Email", { exact: true })
    .fill(`${user}@maintainops.test`);
  await page
    .getByLabel("Password", { exact: true })
    .fill("Browser-test-password-482");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Overview", exact: true }),
  ).toBeVisible();
}
test("technician completes maintenance with reserved parts and persisted history", async ({
  page,
}) => {
  await login(page, "tech");
  await page.goto("/#work-order/cairo-w1");
  await expect(
    page.getByRole("heading", { name: "Checklist", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("combobox", { name: "Part", exact: true })
    .selectOption("cairo-p1");
  await page.getByLabel("Quantity", { exact: true }).fill("2");
  await page
    .getByRole("button", { name: "Reserve parts", exact: true })
    .click();
  await expect(page.getByText("Oil filter × 2")).toBeVisible();
  await page
    .getByRole("button", { name: "Update status", exact: true })
    .click();
  await expect(page.getByLabel("Next status")).toHaveValue("blocked");
  for (const label of [
    "Isolate and verify zero energy",
    "Inspect and record condition",
    "Restore guards and test",
  ]) {
    await page
      .getByRole("button", { name: `Complete: ${label}`, exact: true })
      .click();
    await expect(
      page.getByRole("button", { name: `Undo: ${label}`, exact: true }),
    ).toBeVisible();
  }
  await page.getByLabel("Next status").selectOption("completed");
  await page
    .getByLabel("Completion note")
    .fill("Filter replaced; guards restored and operation checked.");
  await page
    .getByRole("button", { name: "Update status", exact: true })
    .click();
  await expect(page.getByText("consumed", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText("completed", { exact: true })).toBeVisible();
  await page.goto("/#asset/cairo-a1");
  await expect(
    page.getByText("Filter replaced; guards restored and operation checked."),
  ).toBeVisible();
});
test("viewer can search assets but cannot access write forms", async ({
  page,
}) => {
  await login(page, "viewer");
  await page.getByRole("link", { name: "Assets", exact: true }).click();
  await page.getByLabel("Search assets").fill("Chiller 2");
  await expect(
    page.getByRole("link", { name: "Chiller 2", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Create asset", exact: true }),
  ).toHaveCount(0);
  await expect(page.getByLabel("Operating site").locator("option")).toHaveCount(
    1,
  );
});
test("open work retains execution attachments after a browser reload", async ({
  page,
}) => {
  await login(page);
  await page.goto("/#work-order/cairo-w2");
  await page.getByLabel("Attachment").setInputFiles({
    name: "alignment-note.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("Alignment checked before restart."),
  });
  await page
    .getByRole("button", { name: "Attach evidence", exact: true })
    .click();
  await expect(
    page.getByRole("link", { name: "alignment-note.txt", exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("link", { name: "alignment-note.txt", exact: true }),
  ).toBeVisible();
});
test("asset detail shows its persisted equipment parent", async ({ page }) => {
  await login(page);
  const headers = { origin: "http://127.0.0.1:3101" };
  const parent = await page.request.post("/api/sites/cairo/assets", {
    headers,
    data: {
      name: "Press line",
      tag: "PRESS-LINE",
      category: "Production line",
      locationId: "cairo-loc1",
    },
  });
  const child = await page.request.post("/api/sites/cairo/assets", {
    headers,
    data: {
      name: "Press line motor",
      tag: "PRESS-MOTOR",
      category: "Motor",
      locationId: "cairo-loc1",
      parentAssetId: (await parent.json()).id,
    },
  });
  await page.goto(`/#asset/${(await child.json()).id}`);
  await expect(
    page.getByRole("link", { name: "PRESS-LINE — Press line", exact: true }),
  ).toBeVisible();
});
test("cross-site deep links display the actual record site", async ({
  page,
}) => {
  await login(page);
  await page.goto("/#work-order/leeds-w1");
  await expect(
    page.getByRole("combobox", { name: "Operating site" }),
  ).toHaveValue("leeds");
  await page.goto("/#asset/porto-a1");
  await expect(
    page.getByRole("combobox", { name: "Operating site" }),
  ).toHaveValue("porto");
});
test("purchase request passes independent review and partial receiving", async ({
  page,
}) => {
  await login(page, "manager");
  await page.getByRole("link", { name: "Purchasing", exact: true }).click();
  await page
    .getByRole("combobox", { name: "Supplier", exact: true })
    .selectOption("supplier1");
  await page.getByLabel("Part to purchase").selectOption("cairo-p2");
  await page.getByLabel("Order quantity").fill("4");
  await page.getByRole("button", { name: "Create purchase draft" }).click();
  await page.getByLabel("Decision note").fill("Replenish the belt stock");
  await page.getByRole("button", { name: "Submit for approval" }).click();
  await expect(
    page.getByText("A different manager must review this request."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await login(page);
  await page.getByRole("link", { name: "Purchasing", exact: true }).click();
  await page.getByLabel("Decision note").fill("Budget approved");
  await page.getByRole("button", { name: "Record decision" }).click();
  await page.getByLabel("Receipt quantity").fill("2");
  await page.getByRole("button", { name: "Receive stock" }).click();
  await expect(
    page.getByRole("combobox", { name: "Purchase line", exact: true }),
  ).toContainText("2 outstanding");
  await page.getByLabel("Receipt quantity").fill("2");
  await page.getByRole("button", { name: "Receive stock" }).click();
  await expect(page.getByText("received", { exact: true })).toBeVisible();
});
test("failed inspection exposes its corrective work order", async ({
  page,
}) => {
  await login(page);
  await page.getByRole("link", { name: "Inspections", exact: true }).click();
  await page
    .getByRole("combobox", { name: "Asset", exact: true })
    .selectOption("cairo-a1");
  await page.getByLabel("Inspection result").selectOption("fail");
  await page
    .getByLabel("Inspection notes")
    .fill("Guard mount is loose and needs repair");
  await page.getByLabel("Corrective work due date").fill("2026-09-15");
  await page.getByRole("button", { name: "Record result" }).click();
  await page
    .getByRole("link", { name: "Corrective work order", exact: true })
    .click();
  await expect(
    page.getByText("Guard mount is loose and needs repair", { exact: true }),
  ).toBeVisible();
});
test("saved view restores filter and browser navigation remains usable", async ({
  page,
}) => {
  await login(page);
  await page.getByRole("link", { name: "Saved views", exact: true }).click();
  await page.getByLabel("View name").fill("Seal queue");
  await page.getByLabel("Search text").fill("Inspect seals");
  await page.getByRole("button", { name: "Save view", exact: true }).click();
  await page.getByRole("link", { name: "Seal queue", exact: true }).click();
  await expect(page.getByLabel("Search work orders")).toHaveValue(
    "Inspect seals",
  );
  await page.goBack();
  await expect(
    page.getByRole("heading", { name: "Your saved views" }),
  ).toBeVisible();
});
test("all modules render without browser errors and remain usable on mobile", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await login(page);
  await expect(
    page.getByText("Overdue work orders", { exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: "test-results/maintainops-overview.png",
    fullPage: true,
  });
  for (const name of [
    "Assets",
    "Work orders",
    "Preventive plans",
    "Parts & stock",
    "Purchasing",
    "Suppliers",
    "Technician schedule",
    "Inspections",
    "Meter readings",
    "Incidents",
    "Notifications",
    "Audit history",
    "Saved views",
    "Import / export",
    "Organization",
  ]) {
    await page.getByRole("link", { name, exact: true }).first().click();
    await expect(
      page.getByRole("heading", { name, exact: true }).first(),
    ).toBeVisible();
    await expect(page.getByRole("alert")).toHaveCount(0);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("link", { name: "Overview", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Overview", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  for (const name of ["Assets", "Work orders", "Organization"]) {
    await page.getByRole("link", { name, exact: true }).first().click();
    await expect(page.locator("table").first()).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
  }
  expect(errors).toEqual([]);
});

test("relationship picker reaches newly imported assets beyond the first hundred", async ({
  page,
}) => {
  await login(page);
  const csv =
    "tag,name,category,locationId,serial,warrantyUntil\n" +
    Array.from(
      { length: 105 },
      (_, i) =>
        `EXTRA-${String(i).padStart(3, "0")},Extended pump ${i},Hydraulic,cairo-loc1,,`,
    ).join("\n");
  const imported = await page.request.post("/api/sites/cairo/assets/import", {
    headers: { origin: "http://127.0.0.1:3101" },
    data: { csv },
  });
  expect(imported.status()).toBe(200);
  await page.getByRole("link", { name: "Work orders", exact: true }).click();
  await page
    .getByLabel("Title", { exact: true })
    .fill("Service the extended inventory");
  await page.getByLabel("Search asset options").fill("Extended pump 104");
  await expect(
    page.getByRole("combobox", { name: "Asset", exact: true }),
  ).toContainText("EXTRA-104 — Extended pump 104");
  await expect(
    page.getByRole("combobox", { name: "Asset", exact: true }),
  ).toBeEnabled();
  await page
    .getByRole("combobox", { name: "Asset", exact: true })
    .selectOption({ label: "EXTRA-104 — Extended pump 104" });
  await page.getByLabel("Due date", { exact: true }).fill("2026-09-20");
  await page
    .getByRole("button", { name: "Create work order", exact: true })
    .click();
  await expect(
    page.getByRole("heading", {
      name: "Service the extended inventory",
      exact: true,
    }),
  ).toBeVisible();
});
test("keyboard skip link and retry after a failed read preserve navigation", async ({
  page,
}) => {
  await login(page);
  await page.keyboard.press("Tab");
  await page.getByRole("link", { name: "Skip to content" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#main-content")).toBeFocused();
  await expect(
    page.getByRole("heading", { name: "Overview", exact: true }),
  ).toBeVisible();
  await page.route("**/api/sites/cairo/assets?*", (route) =>
    route.fulfill({
      status: 503,
      contentType: "application/json",
      body: JSON.stringify({ error: "Maintenance read unavailable" }),
    }),
  );
  await page.getByRole("link", { name: "Assets", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Maintenance read unavailable" }).first()).toContainText(
    "Maintenance read unavailable",
  );
  await page.unroute("**/api/sites/cairo/assets?*");
  await page.getByRole("button", { name: "Retry loading" }).click();
  await page.getByRole("button", { name: "Retry options" }).click();
  await expect(page.getByRole("table")).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("new site asset configuration supports failed edits, cancellation, retirement and reload", async ({
  page,
}) => {
  await login(page);
  await page.getByRole("link", { name: "Organization", exact: true }).click();
  await page.getByLabel("Site name", { exact: true }).fill("New service depot");
  await page.getByRole("button", { name: "Create site", exact: true }).click();
  await expect(page.getByLabel("Operating site")).toContainText(
    "New service depot",
  );
  await page
    .getByLabel("Operating site")
    .selectOption({ label: "New service depot" });
  await page.getByLabel("New location name").fill("Workshop");
  await page
    .getByRole("button", { name: "Create location", exact: true })
    .click();
  await expect(page.getByText("Saved successfully").first()).toBeVisible();
  await page.getByRole("link", { name: "Assets", exact: true }).click();
  await expect(page.getByText("0 assets", { exact: true })).toBeVisible();
  await page.getByLabel("Asset name", { exact: true }).fill("Depot pump");
  await page.getByLabel("Asset tag").fill("DEPOT-001");
  await page.getByLabel("Category", { exact: true }).fill("Pump");
  await page
    .getByRole("combobox", { name: "Location", exact: true })
    .selectOption({ label: "Workshop" });
  await page.getByRole("button", { name: "Create asset", exact: true }).click();
  await page.getByRole("link", { name: "Depot pump", exact: true }).click();
  await page.getByRole("button", { name: "Edit asset", exact: true }).click();
  await page.getByLabel("Name", { exact: true }).fill("Revised depot pump");
  await page.route("**/api/assets/*", (route) =>
    route.request().method() === "PATCH"
      ? route.fulfill({
          status: 503,
          contentType: "application/json",
          body: JSON.stringify({ error: "Temporary save failure" }),
        })
      : route.continue(),
  );
  await page.getByRole("button", { name: "Save asset", exact: true }).click();
  await expect(page.getByRole("alert")).toHaveText("Temporary save failure");
  await expect(page.getByLabel("Name", { exact: true })).toHaveValue(
    "Revised depot pump",
  );
  await page.unroute("**/api/assets/*");
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Close Edit asset" }).click();
  await page.getByRole("button", { name: "Edit asset", exact: true }).click();
  await expect(page.getByLabel("Name", { exact: true })).toHaveValue(
    "Depot pump",
  );
  await page.getByLabel("Asset status").selectOption("retired");
  await page.getByRole("button", { name: "Save asset", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.reload();
  await expect(
    page.getByText("Asset status changed from operational to retired", {
      exact: true,
    }),
  ).toBeVisible();
});
