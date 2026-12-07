import { expect, test, type Page } from "@playwright/test";
import { answerText, type AnswerId } from "../../app/ball/answers";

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
  await page.getByRole("button", { name: "Ask a question" }).evaluate((button: HTMLButtonElement) => {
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
  await page.clock.runFor(40);
  await expect(page.getByRole("status")).toHaveText("Without a doubt");
});

test("lets the 3D face surface gradually before revealing the answer", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.clock.install();
  await page.goto("/");
  await expect(stage(page)).toHaveAttribute("data-renderer", "3d");
  const input = page.getByRole("textbox");
  await input.fill("Interstate 60?");
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + 150));
  await page.getByRole("button", { name: "Ask a question" }).evaluate((button: HTMLButtonElement) => button.click());

  await page.clock.runFor(1400);
  await expect(page.getByRole("status")).toHaveText("The ball is rolling…");
  await page.clock.runFor(1300);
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
    { width: 320, random: .725, text: "Сконцентруйся і запитай знову" },
    { width: 530, random: .725, text: "Сконцентруйся і запитай знову" },
  ]) {
    await page.setViewportSize({ width, height: 740 });
    const input = page.getByRole("textbox");
    await input.fill("Піде дощ?");
    await page.getByRole("button", { name: "Поставити питання" }).evaluate(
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
    const proportions = await page.locator(".ball-2d").evaluate((shell) => {
      const lensElement = shell.querySelector(".ball-2d-lens")!;
      const lens = lensElement.getBoundingClientRect();
      const face = shell.querySelector(".ball-2d-face")!.getBoundingClientRect();
      return {
        lens: lens.width / shell.getBoundingClientRect().width,
        face: face.width / lens.width,
        clipsFace: getComputedStyle(lensElement).overflow === "hidden",
      };
    });
    expect(proportions.lens).toBeGreaterThan(.42);
    expect(proportions.lens).toBeLessThan(.48);
    expect(proportions.face).toBeGreaterThan(.87);
    expect(proportions.face).toBeLessThan(.98);
    expect(proportions.clipsFace).toBe(true);
    const { clipping, firstWordLines } = await page.locator(".ball-2d-face span").evaluate((label) => {
      const triangle = label.parentElement!.getBoundingClientRect();
      const text = document.createRange();
      text.selectNodeContents(label);
      const clipping = Math.max(...Array.from(text.getClientRects(), (line) => {
        const lineCenter = line.left + line.width / 2;
        const triangleCenter = triangle.left + triangle.width / 2;
        const glyphHeight = line.top + line.height * .45 - triangle.top;
        const halfWidth = triangle.width * glyphHeight / triangle.height / 2;
        return Math.abs(lineCenter - triangleCenter) + line.width / 2 - halfWidth;
      }));
      const firstWord = document.createRange();
      firstWord.setStart(label.firstChild!, 0);
      firstWord.setEnd(label.firstChild!, label.textContent!.split(" ")[0].length);
      return { clipping, firstWordLines: firstWord.getClientRects().length };
    });
    expect(clipping).toBeLessThanOrEqual(0);
    expect(firstWordLines).toBe(1);
    await page.getByRole("button", { name: "Нове питання" }).click();
  }
});

type FaceLine = { text: string; left: number; right: number; top: number; bottom: number };
type FaceTestWindow = Window & { faceLines: FaceLine[] };

test("fits the full answer catalog inside the 3D face in both languages", async ({ page }) => {
  test.setTimeout(60_000);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => {
    const browser = window as unknown as FaceTestWindow;
    browser.faceLines = [];
    const original = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (text, x, y, maxWidth) {
      if (this.canvas.width === 512 && this.canvas.height === 512) {
        const glyphs = this.measureText(text);
        browser.faceLines.push({
          text,
          left: x - glyphs.actualBoundingBoxLeft,
          right: x + glyphs.actualBoundingBoxRight,
          top: y - glyphs.actualBoundingBoxAscent,
          bottom: y + glyphs.actualBoundingBoxDescent,
        });
      }
      if (maxWidth === undefined) original.call(this, text, x, y);
      else original.call(this, text, x, y, maxWidth);
    };
  });
  await page.goto("/");
  await expect(stage(page)).toHaveAttribute("data-renderer", "3d");

  async function verifyFace(expected: string) {
    await expect(page.getByRole("status")).toHaveText(expected);
    await expect.poll(() => page.evaluate(() =>
      (window as unknown as FaceTestWindow).faceLines.map((line) => line.text).join(" ")),
    ).toBe(expected);
    const lines = await page.evaluate(() => (window as unknown as FaceTestWindow).faceLines);
    for (const line of lines) {
      // The active face UVs form a triangle from (256, 0) to (0, 512) and (512, 512).
      const side = (512 - line.top) / 2;
      expect(line.left, line.text).toBeGreaterThanOrEqual(side);
      expect(line.right, line.text).toBeLessThanOrEqual(512 - side);
      expect(line.bottom, line.text).toBeLessThan(512);
    }
  }

  const ids: AnswerId[] = [6, ...Array.from({ length: 20 }, (_, id) => id).filter((id) => id !== 6),
    "open", "easter-egg"];
  const language = page.getByRole("combobox");
  const input = page.getByRole("textbox");
  for (const id of ids) {
    await language.selectOption("uk");
    await input.fill(id === "open" ? "Кава чи чай?" : id === "easter-egg" ? "Траса 60?" : "Піде дощ?");
    await page.getByRole("button", { name: "Поставити питання" }).evaluate(
      (button: HTMLButtonElement, value) => {
        (window as unknown as FaceTestWindow).faceLines = [];
        const random = Math.random;
        Math.random = () => value;
        try {
          button.click();
        } finally {
          Math.random = random;
        }
      }, typeof id === "number" ? (id + .5) / 20 : 0);
    await verifyFace(answerText(id, "uk"));
    await page.evaluate(() => { (window as unknown as FaceTestWindow).faceLines = []; });
    await language.selectOption("en");
    await verifyFace(answerText(id, "en"));
    await page.getByRole("button", { name: "New question" }).click();
  }
});
