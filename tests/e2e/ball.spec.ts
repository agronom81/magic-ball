import { expect, test } from "@playwright/test";

test.use({ locale: "en-US", reducedMotion: "reduce" });

test("plays the text flow with a keyboard and resets focus", async ({ page }) => {
  await page.goto("/");
  const input = page.getByRole("textbox", { name: "Type your question" });
  const status = page.getByRole("status");
  await input.fill("???");
  await input.press("Enter");
  await expect(page.getByRole("button", { name: "Shake", exact: true })).toBeDisabled();
  await input.fill("Coffee or tea?");
  await input.press("Enter");
  await expect(status).toHaveText("Ready to shake");
  await page.getByRole("button", { name: "Shake", exact: true }).press("Enter");
  await expect(status).toHaveText("Yes or no questions only");
  await expect(page.getByRole("status").filter({ hasText: "Yes or no questions only" })).toHaveCount(1);
  await page.getByRole("button", { name: "New question" }).press("Enter");
  await expect(input).toBeEmpty();
  await expect(input).toBeFocused();
  await expect(status).toBeEmpty();
});

test("preserves question across locale changes", async ({ page }) => {
  await page.goto("/");
  const input = page.getByRole("textbox");
  await input.fill("Чи існує Траса 60?");
  await input.press("Enter");
  await page.getByRole("combobox").selectOption("uk");
  await expect(page.getByRole("status")).toHaveText("Можна струшувати");
  await page.getByRole("button", { name: "Струсити", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Безсумнівно");
  await page.getByRole("combobox").selectOption("en");
  await expect(page.getByRole("status")).toHaveText("Without a doubt");
  await expect(input).toHaveValue("Чи існує Траса 60?");
});
