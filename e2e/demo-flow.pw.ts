import { expect, test, type Page } from "@playwright/test";

/** Collects the errors of a page: an uncaught error or a console error fails the test. */
function watchErrors(page: Page): string[] {
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") {
      problems.push(message.text());
    }
  });
  return problems;
}

/**
 * Runs an action that makes the page reload itself (data-reload), and returns once the reloaded page has loaded.
 * Without the wait, the test's next navigation can cancel that reload (net::ERR_ABORTED).
 */
async function reloadAfter(page: Page, action: () => Promise<void>): Promise<void> {
  const loaded = page.waitForEvent("load");
  await action();
  await loaded;
}

test("demo flow: start, plan, approve, start the works, check, and the notice for passers-by", async ({ page }) => {
  const problems = watchErrors(page);

  await page.goto("/");
  await page.getByRole("button", { name: "Start demo with a fictional site" }).click();
  await expect(page.getByRole("button", { name: "End demo" })).toBeVisible();

  // Site: the sample site is saved as it is.
  await page.goto("/plan/site");
  const siteSaved = page.waitForResponse((r) => r.url().includes("/api/site") && r.request().method() === "PUT");
  await page.locator('form[data-api="/api/site"] button[data-action="save-form"]').click();
  expect((await siteSaved).status()).toBe(200);

  // Planner: a route B plan with its measures and signs, saved and submitted.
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
  await reloadAfter(page, () => page.locator('button[data-action="save-plan"]').click());
  expect((await planSaved).status()).toBe(200);
  const submitted = page.waitForResponse((r) => r.url().includes("/submit") && r.request().method() === "POST");
  await reloadAfter(page, () => page.locator('button[data-action="submit-plan"]').click());
  expect((await submitted).status()).toBe(200);

  // Reviewer: the submitted plan is approved.
  await page.goto("/review");
  await expect(page.locator("article.review-plan")).toHaveCount(1);
  const approved = page.waitForResponse((r) => r.url().includes("/approve") && r.request().method() === "POST");
  await reloadAfter(page, () => page.getByRole("button", { name: "Approve plan" }).click());
  expect((await approved).status()).toBe(200);

  // Inspector: the works start, and the day's check is recorded with every item good.
  await page.goto("/inspect");
  const started = page.waitForResponse((r) => r.url().includes("/api/site/start") && r.request().method() === "POST");
  await reloadAfter(page, () => page.locator('button[data-action="post"]:has-text("Record start of works")').click());
  expect((await started).status()).toBe(200);
  await page.goto("/inspect");
  const items = page.locator(".check-item");
  const count = await items.count();
  for (let index = 0; index < count; index += 1) {
    await items.nth(index).locator("button.good").click();
  }
  await page.locator('input[name="measuredWidth"]').fill("1.8");
  const recorded = page.waitForResponse((r) => r.url().includes("/api/inspections") && r.request().method() === "POST");
  await reloadAfter(page, () => page.locator('button[data-action="submit-form"][data-require-all="true"]').click());
  expect((await recorded).status()).toBe(201);

  // Passer-by: the notice at the start end, with the route in large text at the top.
  await page.goto("/");
  await page.locator('a[href^="/n/"]').click();
  const banner = page.locator(".route-banner");
  await expect(banner).toBeVisible();
  const box = await banner.boundingBox();
  const viewport = page.viewportSize();
  expect(box === null || viewport === null ? 0 : box.height / viewport.height).toBeGreaterThanOrEqual(1 / 3);
  await expect(page.locator(".status-word")).toHaveText("Passable");
  await expect(page.locator("form, input, textarea")).toHaveCount(0);

  expect(problems).toEqual([]);
});
