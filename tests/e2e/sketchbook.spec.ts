import { test, expect } from "@playwright/test";

// M7 Sketchbook: the classic bundle must boot on the public page and inside the
// sandboxed editor preview (the design-spec K spike), and D.6 click-to-edit must work.

const frameSel = 'iframe[title="Portfolio preview"]';

// The book bundle is heavy; run these serially so concurrent boots don't time out.
test.describe.configure({ mode: "serial" });

// Local-only noise: on http://localhost the public-page CSP (img-src https:) blocks
// the http sample images and Google fonts CORS; these do not occur on https production.
const ignorable = (t: string) =>
  /Content Security Policy|CORS policy|ERR_FAILED|Failed to load resource|net::/i.test(t);

test("public Sketchbook boots the book (pages built, no real JS errors)", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => {
    if (m.type() === "error" && !ignorable(m.text())) errors.push(m.text());
  });
  await page.goto("/templates/sketchbook");
  await expect.poll(async () => page.locator("#book .c-page").count(), { timeout: 15000 }).toBeGreaterThan(1);
  await expect(page.locator("html")).not.toHaveClass(/book-pending/);
  expect(errors, errors.join("\n")).toEqual([]);
});

test("Sketchbook ?open=1 lands on the contents spread", async ({ page }) => {
  await page.goto("/templates/sketchbook?open=1");
  await expect.poll(async () => page.locator("#book .c-page").count(), { timeout: 15000 }).toBeGreaterThan(1);
  await expect.poll(() => page.evaluate(() => location.hash)).toContain("/contents");
});

test("Sketchbook boots inside the sandboxed editor preview", async ({ page }) => {
  await page.goto("/dev/editor");
  const frame = page.frameLocator(frameSel);
  await expect(frame.locator(".mn-name")).toHaveText("Alex Morgan", { timeout: 15000 });
  await page.getByLabel("Template").selectOption("sketchbook");
  await expect.poll(async () => frame.locator("#book .c-page").count(), { timeout: 20000 }).toBeGreaterThan(1);
});

test("click-to-edit works in the Sketchbook (D.6 tagging)", async ({ page }) => {
  await page.goto("/dev/editor");
  const frame = page.frameLocator(frameSel);
  await expect(frame.locator(".mn-name")).toHaveText("Alex Morgan", { timeout: 15000 });
  await page.getByLabel("Template").selectOption("sketchbook");
  const title = frame.locator("[data-pm]", { hasText: "Tandem Banking App" }).first();
  await expect(title).toBeVisible({ timeout: 20000 });
  await expect(async () => {
    await title.click();
    await expect(title).toHaveAttribute("contenteditable", /plaintext-only|true/);
  }).toPass({ timeout: 15000 });
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("Tandem Renamed");
  await page.keyboard.press("Enter");
  await expect(page.locator(".cm-content")).toContainText("Tandem Renamed", { timeout: 15000 });
});
