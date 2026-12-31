import { test, expect } from "@playwright/test";

// DB-independent smoke tests (landing, auth page, template preview render).
// The full E1–E12 flows (sign up → publish → public page) require the Supabase
// migration to be applied first; they are added as the DB becomes available.

test("landing shows the pitch and four template cards", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByText("Minimal Developer")).toBeVisible();
  await expect(page.getByText("Sketchbook")).toBeVisible();
  await expect(page.getByText("Bento Grid")).toBeVisible();
  await expect(page.getByText("Editorial CV")).toBeVisible();
});

test("login page renders an email + password form", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByLabel("Email")).toBeVisible();
  await expect(page.getByLabel("Password")).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
});

test("template preview renders the sample in Minimal Developer", async ({ page }) => {
  const res = await page.goto("/templates/minimal");
  expect(res?.status()).toBe(200);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByText("Alex Morgan")).toBeVisible();
  // exactly one h1 on a public page (S-AX-1)
  expect(await page.locator("h1").count()).toBe(1);
});
