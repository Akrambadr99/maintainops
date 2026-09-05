import { test, expect } from "@playwright/test";
test("physical counts and completed site transfers reconcile both ledgers after reload", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByLabel("Email", { exact: true })
    .fill("admin@maintainops.test");
  await page
    .getByLabel("Password", { exact: true })
    .fill("Browser-test-password-482");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.getByRole("link", { name: "Parts & stock", exact: true }).click();
  await page
    .getByLabel("Operating site")
    .selectOption({ label: "Cairo Manufacturing" });
  await page.getByRole("button", { name: "Oil filter", exact: true }).click();
  await page
    .getByRole("button", { name: "Record physical count", exact: true })
    .click();
  await page.getByLabel("Counted physical quantity").fill("8");
  await page.getByLabel("Stock operation reason").fill("Verified shelf count");
  await page.getByRole("button", { name: "Apply physical count" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText(/8 counted/)).toBeVisible();
  await page.getByRole("button", { name: "Transfer to another site" }).click();
  await page
    .getByLabel("Receiving site")
    .selectOption({ label: "Leeds Distribution" });
  await expect(page.getByText(/Receiving catalog:/)).toBeVisible();
  await page.getByLabel("Transfer quantity").fill("2");
  await page
    .getByLabel("Stock operation reason")
    .fill("Verified delivery to Leeds");
  await page.getByRole("button", { name: "Record completed transfer" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(
    page.getByText("6 on hand / 0 reserved / 6 available."),
  ).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Oil filter", exact: true }).click();
  await expect(
    page.getByText(/Site transfer: Verified delivery to Leeds/),
  ).toBeVisible();
  await expect(page.getByText(/8 counted/)).toBeVisible();
  await page
    .getByLabel("Operating site")
    .selectOption({ label: "Leeds Distribution" });
  await page.getByRole("button", { name: "Oil filter", exact: true }).click();
  await expect(
    page.getByText(/Site transfer: Verified delivery to Leeds/),
  ).toBeVisible();
  await expect(
    page.getByText("5 on hand / 0 reserved / 5 available."),
  ).toBeVisible();
});
