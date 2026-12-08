import { expect, test } from "@playwright/test";

test.use({ locale: "en-US", reducedMotion: "reduce" });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    class Recognition {
      lang = "";
      onresult?: (event: { resultIndex: number; results: unknown[] }) => void;
      onspeechstart?: () => void;

      start() {
        document.documentElement.dataset.speechLanguage = this.lang;
        document.addEventListener("test-speech-start", () => this.onspeechstart?.());
        document.addEventListener("test-transcript", (event) => {
          if (document.documentElement.dataset.micTakenByWaveform) return;
          const { text, final } = (event as CustomEvent<{ text: string; final: boolean }>).detail;
          this.onresult?.({
            resultIndex: 0,
            results: [{ 0: { transcript: text }, isFinal: final }],
          });
        });
      }

      abort() {
        const root = document.documentElement;
        root.dataset.speechAborts = String(Number(root.dataset.speechAborts ?? 0) + 1);
      }
    }

    Object.defineProperty(window, "SpeechRecognition", { value: Recognition });
    Object.defineProperty(DeviceMotionEvent, "requestPermission", {
      value: async () => "denied", configurable: true,
    });
    Object.defineProperty(navigator, "vibrate", {
      value: (pattern: number | number[]) => {
        const root = document.documentElement;
        root.dataset.haptics = String(pattern);
        root.dataset.hapticCount = String(Number(root.dataset.hapticCount ?? 0) + 1);
        return true;
      },
    });
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
      value: () => Promise.reject(new DOMException("Denied", "NotAllowedError")),
      configurable: true,
    });
  });
});

function transcript(page: import("@playwright/test").Page, text: string, final: boolean) {
  return page.evaluate(({ text, final }) => {
    document.dispatchEvent(new CustomEvent("test-transcript", { detail: { text, final } }));
  }, { text, final });
}

test("arms physical shaking only on the final transcript", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => {
    Object.defineProperty(DeviceMotionEvent, "requestPermission", {
      value: async () => navigator.userActivation.isActive ? "granted" : "denied",
    });
  });
  await page.getByRole("button", { name: "Speak your question" }).click();
  const status = page.getByRole("status");
  await transcript(page, "Interstate", false);
  await motion(page, 25);
  await expect(page.getByRole("textbox")).toHaveValue("Interstate");
  await expect(status).toHaveText("Listening…");
  await transcript(page, "Interstate 60?", true);
  await expect(async () => {
    await motion(page, 0);
    await expect(status).toHaveText("Ready to shake", { timeout: 100 });
  }).toPass({ timeout: 900, intervals: [25] });
  await expect(page.getByRole("button", { name: "Enable motion" })).toHaveCount(0);
  await motion(page, 25);
  await motion(page, 25);
  await expect(status).toHaveText("Without a doubt");
  await expect(page.getByRole("textbox")).toHaveValue("Interstate 60?");
  await expect(page.locator("html")).toHaveAttribute("data-speech-aborts", "1");
  await expect(page.locator("html")).toHaveAttribute("data-haptic-count", "1");
  await expect(page.locator("html")).toHaveAttribute("data-haptics", "100,80,250");
});

function motion(page: import("@playwright/test").Page, x: number | null) {
  return page.evaluate((x) => {
    window.dispatchEvent(new DeviceMotionEvent("devicemotion", {
      acceleration: x === null ? undefined : { x, y: 0, z: 0 },
    }));
  }, x);
}

test.describe("Chrome on Android", () => {
  test.use({
    locale: "uk-UA",
    userAgent: "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Mobile Safari/537.36",
  });

  test("dictates without keeping or restoring focus on the text field", async ({ page }) => {
    await page.goto("/");
    const input = page.getByRole("textbox");
    await input.focus();
    // Models activating the voice control on a touch browser that does not focus buttons.
    await page.getByRole("button", { name: "Сказати вголос" }).dispatchEvent("click");
    const status = page.getByRole("status");
    await expect(status).toHaveText("Слухаю…");
    await expect(input).not.toBeFocused();
    await transcript(page, "Траса 60?", true);
    await expect(input).toHaveValue("Траса 60?");
    await expect(input).not.toBeFocused();
  });

  test("transcribes a spoken question and reveals the answer on shake", async ({ page }) => {
    await page.goto("/");
    await page.evaluate(() => {
      Object.defineProperty(DeviceMotionEvent, "requestPermission", { value: undefined });
      Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
        value: () => {
          // Model Android depriving the speech service of input during a parallel capture.
          document.documentElement.dataset.micTakenByWaveform = "true";
          return new Promise(() => {});
        },
      });
    });

    const status = page.getByRole("status");
    await page.getByRole("button", { name: "Сказати вголос" }).click();
    await expect(status).toHaveText("Слухаю…");
    const wave = page.locator("canvas.voice-wave");
    const inkHeight = () => wave.evaluate((canvas: HTMLCanvasElement) => {
      const { width, height } = canvas;
      const pixels = canvas.getContext("2d")!.getImageData(0, 0, width, height).data;
      let rows = 0;
      for (let row = 0; row < height; row++) {
        if (pixels.subarray(row * width * 4 + 3, (row + 1) * width * 4).some((value, i) => i % 4 === 0 && value > 100)) rows++;
      }
      return rows;
    });
    await expect(wave).toBeVisible();
    await expect.poll(inkHeight).toBeGreaterThan(0);
    const idleHeight = await inkHeight();
    await page.evaluate(() => document.dispatchEvent(new Event("test-speech-start")));
    await expect.poll(inkHeight).toBeGreaterThan(idleHeight + 5);
    await transcript(page, "Траса 60?", true);
    await expect(page.getByRole("textbox")).toHaveValue("Траса 60?");
    await expect(wave).toHaveCount(0);
    await expect(async () => {
      await motion(page, 0);
      await expect(status).toHaveText("Можна струшувати", { timeout: 100 });
    }).toPass({ timeout: 900, intervals: [25] });
    await motion(page, 25);
    await expect(status).toHaveText("Безсумнівно");
  });
});

test("bounces off both phone edges and returns before revealing a shake answer", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.evaluate(() => {
    Object.defineProperty(DeviceMotionEvent, "requestPermission", { value: undefined });
  });
  const stage = page.locator(".ball-stage");
  const initial = (await stage.boundingBox())!;
  await page.getByRole("button", { name: "Speak your question" }).click();
  await transcript(page, "Interstate 60?", true);
  const status = page.getByRole("status");
  await expect(async () => {
    await motion(page, 0);
    await expect(status).toHaveText("Ready to shake", { timeout: 100 });
  }).toPass({ timeout: 900, intervals: [25] });

  const travel = await page.evaluate(async () => {
    const stage = document.querySelector(".ball-stage")!;
    const positions = [];
    const frame = () => new Promise<number>((resolve) => requestAnimationFrame(resolve));
    window.dispatchEvent(new DeviceMotionEvent("devicemotion", { acceleration: { x: 25, y: 0, z: 0 } }));
    const start = await frame();
    for (let now = start; now - start < 950; now = await frame()) {
      const { left, right } = stage.getBoundingClientRect();
      positions.push({ left, right });
    }
    return positions;
  });
  expect(Math.min(...travel.map(({ left }) => left))).toBeLessThan(20);
  expect(Math.max(...travel.map(({ right }) => right))).toBeGreaterThan(370);
  await expect(status).toHaveText("Without a doubt");
  expect((await stage.boundingBox())!.x).toBeCloseTo(initial.x);
  expect((await stage.boundingBox())!.y).toBeCloseTo(initial.y);
});

test("switches language and cancels old input", async ({ page }) => {
  await page.goto("/");
  const mic = page.getByRole("button", { name: "Speak your question" });
  await expect(mic).toBeVisible();
  await mic.click();
  await expect(page.locator("html")).toHaveAttribute("data-speech-language", "en-US");
  await transcript(page, "Will it", false);
  await page.getByRole("combobox").selectOption("uk");
  await transcript(page, "Late result", true);
  await expect(page.getByRole("textbox")).toHaveValue("Will it");
  await expect(page.getByRole("status")).toBeEmpty();
  await page.getByRole("button", { name: "Сказати вголос" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-speech-language", "uk-UA");
  await transcript(page, "Траса 60?", true);
  await expect(page.getByRole("status")).toHaveText("Безсумнівно");
});

test("releases late mic access", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => {
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
      value: () => new Promise((resolve) => document.addEventListener("test-mic-grant", () => {
        resolve({ getTracks: () => [{ stop() { document.documentElement.dataset.track = "stopped"; } }] });
      }, { once: true })),
    });
  });
  const mic = page.getByRole("button", { name: "Speak your question" });
  await expect(mic).toBeVisible();
  await mic.click();
  await transcript(page, "Will it", false);
  await page.getByRole("button", { name: "Cancel listening" }).click();
  await page.evaluate(() => document.dispatchEvent(new Event("test-mic-grant")));
  await transcript(page, "Late result", true);
  await expect(page.locator("html")).toHaveAttribute("data-track", "stopped");
  await expect(page.getByRole("textbox")).toHaveValue("Will it");
  await expect(page.getByRole("status")).toBeEmpty();
});

test("rolls after a voice question if motion permission is denied", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Speak your question" }).click();
  await transcript(page, "Interstate 60?", true);
  await expect(page.getByRole("status")).toHaveText("Without a doubt");
});

test("rolls after a voice question if the browser has no sensor data", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => {
    Object.defineProperty(DeviceMotionEvent, "requestPermission", { value: undefined });
  });
  await page.getByRole("button", { name: "Speak your question" }).click();
  await transcript(page, "Interstate 60?", true);
  await motion(page, null);
  await expect(page.getByRole("status")).toHaveText("Without a doubt");
});

test("cancels a transcript when browser locale changes", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Speak your question" }).click();
  await transcript(page, "Will it", false);
  await page.evaluate(() => {
    Object.defineProperty(navigator, "languages", { value: ["uk-UA"] });
    window.dispatchEvent(new Event("languagechange"));
  });
  await expect(page.locator("html")).toHaveAttribute("lang", "uk");
  await transcript(page, "Late result", true);
  await expect(page.getByRole("textbox")).toHaveValue("Will it");
  await expect(page.getByRole("status")).toBeEmpty();
  await expect(page.locator("html")).toHaveAttribute("data-speech-aborts", "1");
});
