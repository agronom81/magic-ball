import { expect, test } from "@playwright/test";

test.use({ locale: "en-US", reducedMotion: "reduce" });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    class Recognition {
      lang = "";
      onresult?: (event: { resultIndex: number; results: unknown[] }) => void;

      start() {
        document.documentElement.dataset.speechLanguage = this.lang;
        document.addEventListener("test-transcript", (event) => {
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

test("arms only on the final transcript", async ({ page }) => {
  await page.goto("/");
  const mic = page.getByRole("button", { name: "Speak your question" });
  await expect(mic).toBeVisible();
  await mic.click();
  await transcript(page, "Will it", false);
  await expect(page.getByRole("textbox")).toHaveValue("Will it");
  await expect(page.getByRole("button", { name: "Shake", exact: true })).toBeDisabled();
  await transcript(page, "Will it rain?", true);
  await expect(page.getByRole("status")).toHaveText("Ready to shake");
  await expect(page.getByRole("textbox")).toHaveValue("Will it rain?");
  await expect(page.locator("html")).toHaveAttribute("data-speech-aborts", "1");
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
  await expect(page.getByRole("button", { name: "Струсити", exact: true })).toBeDisabled();
  await page.getByRole("button", { name: "Сказати вголос" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-speech-language", "uk-UA");
  await transcript(page, "Піде дощ?", true);
  await expect(page.getByRole("status")).toHaveText("Можна струшувати");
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

test("keeps button access after denied permissions", async ({ page }) => {
  await page.goto("/");
  const mic = page.getByRole("button", { name: "Speak your question" });
  await expect(mic).toBeVisible();
  await mic.click();
  await page.getByRole("button", { name: "Cancel listening" }).click();
  const input = page.getByRole("textbox");
  await input.fill("Interstate 60?");
  await input.press("Enter");
  await page.getByRole("button", { name: "Enable motion" }).click();
  await expect(page.getByText("Motion permission was denied.")).toBeVisible();
  await page.getByRole("button", { name: "Shake", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Without a doubt");
  await expect(page.locator("html")).toHaveAttribute("data-haptics", "100,80,250");
});

test("accepts one roll when motion and the button fire together", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(DeviceMotionEvent, "requestPermission", { value: undefined });
  });
  await page.goto("/");
  const input = page.getByRole("textbox");
  await input.fill("Interstate 60?");
  await input.press("Enter");
  const shake = page.getByRole("button", { name: "Shake", exact: true });
  await expect(shake).toBeEnabled();
  await shake.evaluate((button: HTMLButtonElement) => {
    window.dispatchEvent(new DeviceMotionEvent("devicemotion", {
      acceleration: { x: 25, y: 0, z: 0 },
    }));
    button.click();
  });
  await expect(page.getByRole("status")).toHaveText("Without a doubt");
  await expect(page.locator("html")).toHaveAttribute("data-haptic-count", "1");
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
  await expect(page.getByRole("button", { name: "Струсити", exact: true })).toBeDisabled();
  await expect(page.locator("html")).toHaveAttribute("data-speech-aborts", "1");
});
