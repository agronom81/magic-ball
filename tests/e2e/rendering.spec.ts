import { expect, test, type Page } from "@playwright/test";

test.use({ locale: "en-US" });

function stage(page: Page) {
  return page.locator(".ball-stage");
}

async function disableWebGL(page: Page) {
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, options?: unknown) {
      return type.startsWith("webgl") ? null : getContext.call(this, type, options);
    } as typeof getContext;
  });
}

async function askAboutInterstate(page: Page) {
  const input = page.getByRole("textbox");
  await input.fill("Interstate 60?");
  await input.press("Enter");
  await page.getByRole("button", { name: "Shake", exact: true }).click();
}

test("starts in 2D before scene load", async ({ request }) => {
  const response = await request.get("/");
  expect(await response.text()).toContain('data-renderer="2d"');
});

test("can finish without WebGL", async ({ page }) => {
  await disableWebGL(page);
  await page.goto("/");
  await askAboutInterstate(page);
  await expect(stage(page)).toHaveAttribute("data-renderer", "2d");
  await expect(page.locator(".ball-2d")).toHaveAttribute("data-theme", "easter-egg");
  await expect(page.getByRole("status")).toHaveText("Without a doubt");
  await page.getByRole("combobox").selectOption("uk");
  await expect(page.getByRole("status")).toHaveText("Безсумнівно");
});

test("preserves the chosen result after context loss", async ({ page }) => {
  await page.goto("/");
  await expect(stage(page)).toHaveAttribute("data-renderer", "3d");
  const input = page.getByRole("textbox");
  await input.fill("Interstate 60?");
  await input.press("Enter");
  await page.getByRole("button", { name: "Shake", exact: true }).evaluate((button: HTMLButtonElement) => {
    button.click();
    document.querySelector("canvas.ball-canvas")?.dispatchEvent(new Event("webglcontextlost", { cancelable: true }));
  });
  await expect(stage(page)).toHaveAttribute("data-renderer", "2d");
  await expect(page.locator(".ball-2d")).toHaveAttribute("data-theme", "easter-egg");
  await expect(page.getByRole("status")).toHaveText("Without a doubt");
  await expect(page.getByRole("status").filter({ hasText: "Without a doubt" })).toHaveCount(1);
});

test("reveals without animation with reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await disableWebGL(page);
  await page.clock.install();
  await page.goto("/");
  const input = page.getByRole("textbox");
  await input.fill("Interstate 60?");
  await input.press("Enter");
  await page.getByRole("button", { name: "Shake", exact: true }).click();
  await page.clock.runFor(40);
  await expect(page.getByRole("status")).toHaveText("Without a doubt");
});
