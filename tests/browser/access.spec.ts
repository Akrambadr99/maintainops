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
test("access edits expire an active session and restore only authorized sites after sign-in", async ({
  page,
  browser,
}) => {
  await login(page, "admin@maintainops.test");
  await page.getByRole("link", { name: "Organization", exact: true }).click();
  await page
    .getByLabel("Operating site")
    .selectOption({ label: "Cairo Manufacturing" });
  await page
    .getByLabel("Full name", { exact: true })
    .fill("Access journey user");
  await page.getByLabel("User email").fill("access-journey@maintainops.test");
  await page
    .getByLabel("Initial password (12 or more characters)")
    .fill(password);
  await page.getByLabel("Initial role").selectOption("viewer");
  await page.getByRole("button", { name: "Create user", exact: true }).click();
  const edit = page.getByRole("button", {
    name: "Edit access for Access journey user",
  });
  await expect(edit).toBeVisible();
  const context = await browser.newContext(),
    person = await context.newPage();
  try {
    await login(person, "access-journey@maintainops.test");
    await expect(
      person.getByLabel("Operating site").locator("option"),
    ).toHaveText(["Cairo Manufacturing"]);
    await edit.click();
    await page.getByRole("dialog").getByLabel("Leeds Distribution").check();
    await page.getByRole("dialog").getByLabel("Cairo Manufacturing").uncheck();
    await page
      .getByRole("button", { name: "Save access", exact: true })
      .click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await person.getByRole("link", { name: "Assets", exact: true }).click();
    await expect(person.getByLabel("Email", { exact: true })).toBeVisible();
    await login(person, "access-journey@maintainops.test");
    await expect(
      person.getByLabel("Operating site").locator("option"),
    ).toHaveText(["Leeds Distribution"]);
    await person.reload();
    await expect(
      person.getByLabel("Operating site").locator("option"),
    ).toHaveText(["Leeds Distribution"]);
    await page.reload();
    await page.getByRole("link", { name: "Organization", exact: true }).click();
    await edit.click();
    await expect(
      page.getByRole("dialog").getByLabel("Leeds Distribution"),
    ).toBeChecked();
    await expect(
      page.getByRole("dialog").getByLabel("Cairo Manufacturing"),
    ).not.toBeChecked();
  } finally {
    await context.close();
  }
});
