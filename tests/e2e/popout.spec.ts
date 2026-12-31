import { test, expect } from "@playwright/test";

// M5 pop-out editor (E6) against the in-memory dev harness (two windows share a
// BroadcastChannel keyed by the portfolio id; no DB/auth).

test("E6: pop out → type in pop-out updates main preview; click-to-edit in main updates pop-out; close docks with history", async ({
  context,
  page,
}) => {
  await page.goto("/dev/editor");
  const frame = page.frameLocator('iframe[title="Portfolio preview"]');
  await expect(frame.locator(".mn-name")).toHaveText("Alex Morgan", { timeout: 15000 });

  // Pop out → a second window opens and takes ownership.
  const [popup] = await Promise.all([
    context.waitForEvent("page"),
    page.getByRole("button", { name: "Pop out" }).click(),
  ]);
  await popup.waitForLoadState();
  await expect(page.getByText("Editing in the pop-out window")).toBeVisible({ timeout: 10000 });

  // Type in the pop-out source → main preview updates.
  const popCm = popup.locator(".cm-content");
  await popCm.click();
  await popup.keyboard.press("ControlOrMeta+a");
  await popup.keyboard.type("---\ntemplate: minimal\nname: Popout Edited\n---\n\nhello world\n");
  await expect(frame.locator(".mn-name")).toHaveText("Popout Edited", { timeout: 10000 });

  // Click-to-edit in the main preview → pop-out source updates.
  const name = frame.locator(".mn-name");
  await expect(async () => {
    await name.click();
    await expect(name).toHaveAttribute("contenteditable", /plaintext-only|true/);
  }).toPass({ timeout: 10000 });
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("Clicked In Main");
  await page.keyboard.press("Enter");
  await expect(popup.locator(".cm-content")).toContainText("name: Clicked In Main", { timeout: 10000 });

  // Close the pop-out → main docks with the latest text; undo (one step) works.
  await popup.close();
  await expect(page.getByText("Editing in the pop-out window")).toHaveCount(0, { timeout: 10000 });
  const mainCm = page.locator(".cm-content");
  await expect(mainCm).toContainText("name: Clicked In Main");
  await mainCm.click();
  await page.keyboard.press("ControlOrMeta+z");
  await expect(mainCm).toContainText("name: Popout Edited");
});
