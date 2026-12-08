import { expect, test } from "@playwright/test";

test.use({ locale: "uk-UA" });

test("uses browser language and remembers manual choice", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("lang", "uk");
  await expect(page.getByRole("heading", { level: 1, name: "Куля 60 — магічна куля відповідей", exact: true })).toBeVisible();
  await expect(page.locator(".ball-controls > :last-child")).toHaveText("Найкраще працює в Google Chrome.");
  await page.getByRole("combobox").selectOption("en");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.getByRole("heading", { level: 1, name: "Ball 60 — Magic Answer Ball", exact: true })).toBeVisible();
  await expect(page.locator(".ball-controls > :last-child")).toHaveText("Works best in Google Chrome.");
});

test("manual choice works with blocked storage", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", {
      get() { throw new DOMException("Storage blocked", "SecurityError"); },
    });
  });
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("lang", "uk");
  await page.getByRole("combobox").selectOption("en");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
});
