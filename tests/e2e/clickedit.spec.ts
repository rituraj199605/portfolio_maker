import { test, expect } from "@playwright/test";

// M4 click-to-edit (E3–E5) exercised against the in-memory dev harness
// (/dev/editor) so no DB/auth is required.

test.describe("click-to-edit", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/dev/editor");
    // Wait for the preview to render the name.
    const frame = page.frameLocator('iframe[title="Portfolio preview"]');
    await expect(frame.locator(".mn-name")).toHaveText("Alex Morgan", { timeout: 15000 });
  });

  test("E3: edit the name in the preview → written back to source; one undo step", async ({ page }) => {
    const frame = page.frameLocator('iframe[title="Portfolio preview"]');
    const name = frame.locator(".mn-name");

    await expect(async () => {
      await name.click();
      await expect(name).toHaveAttribute("contenteditable", /plaintext-only|true/);
    }).toPass({ timeout: 10000 });

    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.type("Alexandra Test");
    await page.keyboard.press("Enter");

    const cm = page.locator(".cm-content");
    await expect(cm).toContainText("name: Alexandra Test");

    // One undo step restores the original.
    await cm.click();
    await page.keyboard.press("ControlOrMeta+z");
    await expect(cm).toContainText("name: Alex Morgan");
  });

  test("E4: editing a value containing ': ' is re-quoted so YAML stays valid", async ({ page }) => {
    const frame = page.frameLocator('iframe[title="Portfolio preview"]');
    const role = frame.locator(".mn-role");

    await expect(async () => {
      await role.click();
      await expect(role).toHaveAttribute("contenteditable", /plaintext-only|true/);
    }).toPass({ timeout: 10000 });

    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.type("Dev: tools and things");
    await page.keyboard.press("Enter");

    await expect(page.locator(".cm-content")).toContainText('role: "Dev: tools and things"');
    await expect(page.getByText(/Preview paused/)).toHaveCount(0);
  });

  test("E5: breaking the YAML pauses the preview with a line number; fixing resumes", async ({ page }) => {
    const cm = page.locator(".cm-content");
    await cm.click();
    await page.keyboard.press("ControlOrMeta+a");
    // 'bad: a: b' is invalid YAML (mapping value) and isn't auto-fixed by bracket closing.
    await page.keyboard.type("---\nname: Alex\nbad: a: b\n---\nhi\n");

    await expect(page.getByText(/Preview paused: line \d+/)).toBeVisible({ timeout: 10000 });
    await expect(page.getByRole("button", { name: "Publish" })).toBeDisabled();
    // Preview did not blank: the last good render still shows the name.
    const frame = page.frameLocator('iframe[title="Portfolio preview"]');
    await expect(frame.locator(".mn-name")).toBeVisible();

    // Fix it.
    await cm.click();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.type("---\nname: Alex Fixed\n---\n\nhello world\n");
    await expect(page.getByText(/Preview paused/)).toHaveCount(0, { timeout: 10000 });
    await expect(frame.locator(".mn-name")).toHaveText("Alex Fixed");
  });
});
