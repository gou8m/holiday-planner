import { test, type Page } from "@playwright/test";

async function onboard(page: Page) {
  await page.goto("/");
  await page.waitForURL("**/onboarding");
  await page.screenshot({ path: "screenshots/01-onboarding-location.png" });
  await page.getByRole("combobox", { name: /^Country/ }).selectOption("IN");
  await page.getByRole("combobox", { name: /^State/ }).selectOption("IN-TG");
  await page.getByRole("button", { name: /Continue/ }).click();
  await page.getByRole("combobox", { name: /^Client country/ }).selectOption("GB");
  await page.getByRole("button", { name: /Continue/ }).click();
  await page.getByRole("radio", { name: /Both working and client/ }).click();
  await page.screenshot({ path: "screenshots/02-onboarding-policy.png" });
  await page.getByRole("button", { name: /Continue/ }).click();
  await page.getByRole("button", { name: /Continue/ }).click();
  await page.getByLabel("Annual entitlement (days)").fill("20");
  await page.getByLabel("Remaining balance (days)").fill("18");
  await page.getByRole("button", { name: /Continue/ }).click();
  await page.getByRole("button", { name: /Finish setup/ }).click();
  await page.waitForURL("**/");
  await page.waitForSelector("text=Eligible holidays");
  await page.waitForTimeout(2500); // let provider data load
}

test("capture all screens", async ({ page }) => {
  test.setTimeout(180_000);
  await onboard(page);
  await page.screenshot({ path: "screenshots/03-dashboard.png", fullPage: true });

  await page.getByRole("link", { name: "Calendar" }).first().click();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: "screenshots/04-calendar-year.png", fullPage: true });
  await page.getByRole("tab", { name: "Month" }).click();
  await page.screenshot({ path: "screenshots/05-calendar-month.png" });
  await page.getByRole("tab", { name: "List" }).click();
  await page.screenshot({ path: "screenshots/06-calendar-list.png", fullPage: true });
  await page.getByRole("tab", { name: "Year" }).click();
  await page.getByRole("button", { name: /^\w{3}, 1 Jan/ }).first().click().catch(() => {});
  await page.waitForTimeout(500);
  await page.screenshot({ path: "screenshots/07-day-panel.png" });
  await page.keyboard.press("Escape");

  await page.getByRole("link", { name: "Optimizer" }).first().click();
  await page.waitForSelector("text=Best plan for your budget");
  await page.waitForTimeout(1500);
  await page.screenshot({ path: "screenshots/08-optimizer.png", fullPage: true });
  await page.getByRole("button", { name: /Add to plan/ }).first().click();
  await page.getByRole("button", { name: /Add to plan/ }).nth(1).click().catch(() => {});

  await page.getByRole("link", { name: "My Leave" }).first().click();
  await page.waitForTimeout(800);
  await page.screenshot({ path: "screenshots/09-leave-plan.png", fullPage: true });

  await page.getByRole("link", { name: "Policies" }).first().click();
  await page.waitForTimeout(1200);
  await page.screenshot({ path: "screenshots/10-policies.png", fullPage: true });

  await page.getByRole("link", { name: "What-if" }).first().click();
  await page.waitForTimeout(1200);
  await page.screenshot({ path: "screenshots/11-what-if.png", fullPage: true });

  await page.getByRole("link", { name: "Settings" }).first().click();
  await page.screenshot({ path: "screenshots/12-settings.png", fullPage: true });

  await page.evaluate(() => (document.documentElement.dataset.theme = "dark"));
  await page.getByRole("link", { name: "Dashboard" }).first().click();
  await page.waitForTimeout(1500);
  await page.evaluate(() => (document.documentElement.dataset.theme = "dark"));
  await page.screenshot({ path: "screenshots/13-dashboard-dark.png", fullPage: true });

  await page.evaluate(() => (document.documentElement.dataset.theme = "light"));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: "screenshots/14-mobile-dashboard.png", fullPage: true });
  await page.getByRole("link", { name: "Calendar" }).last().click();
  await page.waitForTimeout(800);
  await page.screenshot({ path: "screenshots/15-mobile-calendar.png", fullPage: true });
});
