import { test, expect } from "@playwright/test";

// M6: template switcher (E10), "not shown" warnings, and click-to-edit on the
// Bento and Editorial templates — all against the in-memory dev harness.

const frameSel = 'iframe[title="Portfolio preview"]';

test("E10: switch templates rewrites only template: line and lists not-shown content", async ({ page }) => {
  await page.goto("/dev/editor");
  const frame = page.frameLocator(frameSel);
  await expect(frame.locator(".mn-name")).toHaveText("Alex Morgan", { timeout: 15000 });
  const cm = page.locator(".cm-content");
  const select = page.getByLabel("Template");

  await select.selectOption("bento");
  await expect(cm).toContainText("template: bento");
  await expect(frame.locator(".bn-headline")).toBeVisible({ timeout: 10000 });

  // Bento does not show Now / Education → warnings panel lists them.
  await page.getByRole("button", { name: /warning/ }).click();
  await expect(page.getByText(/doesn't show/)).toBeVisible();

  await select.selectOption("editorial");
  await expect(cm).toContainText("template: editorial");
  await expect(frame.locator(".ed-name")).toBeVisible({ timeout: 10000 });

  await select.selectOption("minimal");
  await expect(cm).toContainText("template: minimal");
  await expect(frame.locator(".mn-name")).toBeVisible({ timeout: 10000 });
});

test("click-to-edit works in Bento", async ({ page }) => {
  await page.goto("/dev/editor");
  const frame = page.frameLocator(frameSel);
  await expect(frame.locator(".mn-name")).toHaveText("Alex Morgan", { timeout: 15000 });
  await page.getByLabel("Template").selectOption("bento");
  const name = frame.locator(".bn-name span").first();
  await expect(name).toHaveText("Alex Morgan", { timeout: 10000 });
  await expect(async () => {
    await name.click();
    await expect(name).toHaveAttribute("contenteditable", /plaintext-only|true/);
  }).toPass({ timeout: 10000 });
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("Bento Edited");
  await page.keyboard.press("Enter");
  await expect(page.locator(".cm-content")).toContainText("name: Bento Edited");
});

test("click-to-edit works in Editorial", async ({ page }) => {
  await page.goto("/dev/editor");
  const frame = page.frameLocator(frameSel);
  await expect(frame.locator(".mn-name")).toHaveText("Alex Morgan", { timeout: 15000 });
  await page.getByLabel("Template").selectOption("editorial");
  const name = frame.locator(".ed-name");
  await expect(name).toHaveText("Alex Morgan", { timeout: 10000 });
  await expect(async () => {
    await name.click();
    await expect(name).toHaveAttribute("contenteditable", /plaintext-only|true/);
  }).toPass({ timeout: 10000 });
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("Editorial Edited");
  await page.keyboard.press("Enter");
  await expect(page.locator(".cm-content")).toContainText("name: Editorial Edited");
});
