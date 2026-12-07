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

test("fits Ukrainian answer text inside the fallback triangle on phones", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await disableWebGL(page);
  await page.goto("/");
  await page.getByRole("combobox").selectOption("uk");
  for (const { width, random, text } of [
    { width: 320, random: .47, text: "Знаки вказують на «Так»" },
    { width: 390, random: .67, text: "Зараз неможливо передбачити" },
    { width: 320, random: .52, text: "Відповідь туманна, спробуй ще раз" },
  ]) {
    await page.setViewportSize({ width, height: 740 });
    const input = page.getByRole("textbox");
    await input.fill("Піде дощ?");
    await input.press("Enter");
    await page.getByRole("button", { name: "Струсити", exact: true }).evaluate(
      (button: HTMLButtonElement, value) => {
        const random = Math.random;
        Math.random = () => value;
        try {
          button.click();
        } finally {
          Math.random = random;
        }
      }, random);
    await expect(page.getByRole("status")).toHaveText(text);
    const clipping = await page.locator(".ball-2d-face span").evaluate((label) => {
      const triangle = label.parentElement!.getBoundingClientRect();
      const text = document.createRange();
      text.selectNodeContents(label);
      return Math.max(...Array.from(text.getClientRects(), (line) => {
        const lineCenter = line.left + line.width / 2;
        const triangleCenter = triangle.left + triangle.width / 2;
        const glyphHeight = line.top + line.height * .45 - triangle.top;
        const halfWidth = triangle.width * glyphHeight / triangle.height / 2;
        return Math.abs(lineCenter - triangleCenter) + line.width / 2 - halfWidth;
      }));
    });
    expect(clipping).toBeLessThanOrEqual(0);
    await page.getByRole("button", { name: "Нове питання" }).click();
  }
});
