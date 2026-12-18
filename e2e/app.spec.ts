import { expect, test, type Page } from "@playwright/test";

async function onboard(page: Page, policy = "Only my working-location holidays") {
  await page.goto("/");
  await page.waitForURL("**/onboarding");
  await page.getByRole("combobox", { name: /^Country/ }).selectOption("IN");
  await page.getByRole("combobox", { name: /^State/ }).selectOption("IN-TG");
  await page.getByRole("button", { name: /Continue/ }).click(); // client step
  await page.getByRole("combobox", { name: /^Client country/ }).selectOption("GB");
  await page.getByRole("button", { name: /Continue/ }).click(); // policy
  await page.getByRole("radio", { name: new RegExp(policy) }).click();
  await page.getByRole("button", { name: /Continue/ }).click(); // schedule
  await page.getByRole("button", { name: /Continue/ }).click(); // leave
  await page.getByLabel("Annual entitlement (days)").fill("20");
  await page.getByLabel("Remaining balance (days)").fill("18");
  await page.getByRole("button", { name: /Continue/ }).click(); // prefs
  await page.getByRole("button", { name: /Finish setup/ }).click();
  await page.waitForURL("**/");
}

test("onboarding → dashboard shows computed (not hardcoded) numbers", async ({ page }) => {
  await onboard(page);
  await expect(page.getByText("Leave available")).toBeVisible();
  await expect(page.getByText("Leave left")).toBeVisible();
  // 18 remaining entered during onboarding
  await expect(page.getByText(/^18$/).first()).toBeVisible();
  await expect(page.getByText("Eligible holidays")).toBeVisible();
});

test("optimizer lists real recommendations and adding one deducts leave", async ({ page }) => {
  await onboard(page);
  await page.getByRole("link", { name: "Optimizer" }).first().click();
  await page.waitForSelector("text=Best plan for your budget");
  const card = page.getByRole("button", { name: /Add to plan/ }).first();
  await expect(card).toBeVisible({ timeout: 30_000 });
  await card.click();
  await page.getByRole("link", { name: "My Leave" }).first().click();
  await expect(page.getByText(/day\(s\) deducted/).first()).toBeVisible();
  await expect(page.getByText("Planned (not yet applied)")).toBeVisible();
});

test("UK holidays do not count under a work-only policy but do under client-only", async ({ page }) => {
  await onboard(page);
  await page.getByRole("link", { name: "Policies" }).first().click();
  const count = async () => Number((await page.getByText(/Under this policy you get/).innerText()).match(/get (\d+)/)![1]);
  const work = await count();
  await page.getByRole("radio", { name: /Client-location holidays only/ }).click();
  await expect.poll(count, { timeout: 15_000 }).not.toBe(work);
  await page.getByRole("radio", { name: /Both calendars/ }).click();
  const both = await count();
  expect(both).toBeGreaterThanOrEqual(work);
});

test("clicking a calendar date opens the explanation panel", async ({ page }) => {
  await onboard(page);
  await page.getByRole("link", { name: "Calendar" }).first().click();
  await page.getByRole("button", { name: /^\w{3}, 1 Jan/ }).first().click({ timeout: 20_000 });
  await expect(page.locator("dialog[open]")).toHaveCount(1);
  await expect(page.getByText("Personal events")).toBeVisible();
});

test("mobile layout uses bottom navigation", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await onboard(page);
  await expect(page.locator("nav[aria-label='Main']").last()).toBeVisible();
});
