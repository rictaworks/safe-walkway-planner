import { expect, test, type Page } from "@playwright/test";

/** The horizontal overflow of a page in CSS pixels: how far the page is wider than the phone screen. */
async function overflowOf(page: Page): Promise<number> {
  // A string expression: the e2e code has no DOM types, so the page code is not type-checked here.
  return page.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth");
}

test("the amber banner is shown above the header and the footer links the terms, overview and manual pages", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("This is a demo version. Demo data is erased every day at 03:00 JST.")).toBeVisible();
  const footer = page.locator("footer.notice");
  await expect(footer.getByRole("link", { name: "Terms" })).toHaveAttribute("href", "/legal");
  await expect(footer.getByRole("link", { name: "Overview" })).toHaveAttribute("href", "/lp");
  await expect(footer.getByRole("link", { name: "Manual" })).toHaveAttribute("href", "/manual");
});

test("the consult button and the back link are hidden when this copy has no links configured", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("a.consult")).toHaveCount(0);
  await expect(page.locator("a.demo-list")).toHaveCount(0);
});

test("each page keeps its theme of the mock, whatever the device setting: Demo Home dark, About light", async ({ page }) => {
  for (const scheme of ["dark", "light"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto("/");
    expect(await page.evaluate("getComputedStyle(document.documentElement).backgroundColor")).toBe("rgb(11, 26, 53)");
    await page.goto("/about");
    expect(await page.evaluate("getComputedStyle(document.documentElement).backgroundColor")).toBe("rgb(255, 255, 255)");
  }
});

test("the home page fits a 390 px phone screen with the banner and footer", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".demo-banner")).toBeVisible();
  expect(await overflowOf(page)).toBeLessThanOrEqual(0);
});
