import { expect, test, type Page } from "@playwright/test";

/** The horizontal overflow of a page in CSS pixels: how far the page is wider than the phone screen. */
async function overflowOf(page: Page): Promise<number> {
  // A string expression: the e2e code has no DOM types, so the page code is not type-checked here.
  return page.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth");
}

/** Creates a plan with a route, measures and signs, as a planner would, and returns the plan address. */
async function createPlanWithRows(page: Page): Promise<string> {
  await page.goto("/");
  await page.getByRole("button", { name: "Start demo with a fictional site" }).click();
  await expect(page.getByRole("button", { name: "End demo" })).toBeVisible();
  await page.goto("/plan/site");
  const siteSaved = page.waitForResponse((r) => r.url().includes("/api/site") && r.request().method() === "PUT");
  await page.locator('form[data-api="/api/site"] button[data-action="save-form"]').click();
  expect((await siteSaved).status()).toBe(200);
  await page.goto("/plan/evaluate");
  await Promise.all([page.waitForURL(/\?plan=/), page.locator('button[data-action="create-plan"]').click()]);
  await page.locator('input[name="route"][value="B"]').check();
  for (const kind of ["vehicle_side_fence", "parking_prohibited", "curb_slope", "overhead_protection", "walkway_entry"]) {
    await page.locator('button[data-action="add-row"][data-target="measures"]').click();
    const row = page.locator('[data-rows="measures"] > [data-row]').last();
    await row.locator("select").selectOption(kind);
    await row.locator('input[name$=".s1"]').fill("0");
    await row.locator('input[name$=".s2"]').fill("40");
  }
  for (const position of ["-12", "52"]) {
    await page.locator('button[data-action="add-row"][data-target="signs"]').click();
    const row = page.locator('[data-rows="signs"] > [data-row]').last();
    await row.locator("select").selectOption("pedestrian_route_guidance");
    await row.locator('input[name$=".s"]').fill(position);
    await row.locator('input[name$=".y"]').fill("2.2");
    await row.locator('input[name$=".bottomHeight"]').fill("2.5");
    await row.locator('input[name$=".visibleToPedestrians"]').check();
  }
  const planSaved = page.waitForResponse((r) => r.url().includes("/api/plans/") && r.request().method() === "PUT");
  // The planner reloads the page after a successful save; wait for that reload to finish before moving on.
  const reloaded = page.waitForEvent("load");
  await page.locator('button[data-action="save-plan"]').click();
  expect((await planSaved).status()).toBe(200);
  await reloaded;
  return page.url();
}

test("the planner evaluate page with a plan fits a 390 px phone screen", async ({ page }) => {
  const planAddress = await createPlanWithRows(page);
  await page.goto(planAddress);
  await expect(page.locator('[data-rows="measures"] > [data-row]')).toHaveCount(5);
  expect(await overflowOf(page)).toBeLessThanOrEqual(0);
});

test("the settings page fits a 390 px phone screen", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Start demo with a fictional site" }).click();
  await expect(page.getByRole("button", { name: "End demo" })).toBeVisible();
  await page.goto("/settings");
  await expect(page.locator("table.criteria")).toBeVisible();
  expect(await overflowOf(page)).toBeLessThanOrEqual(0);
});

for (const [path, heading] of [
  ["/legal", "Terms"],
  ["/lp", "Overview"],
  ["/manual", "Manual"],
] as const) {
  test(`the ${path} page fits a 390 px phone screen`, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
    expect(await overflowOf(page)).toBeLessThanOrEqual(0);
  });
}
