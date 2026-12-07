import { expect, test, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { serveExport } from "../../scripts/serve-export.mjs";

test.use({ locale: "en-US", reducedMotion: "reduce" });

async function waitForControl(page: Page) {
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller?.state)).toBe("activated");
}

async function answerOffline(page: Page) {
  const input = page.getByRole("textbox");
  await input.fill("Interstate 60?");
  await input.press("Enter");
  await page.getByRole("button", { name: "Shake", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Without a doubt");
}

test("resolves manifest and worker inside the project scope", async ({ page, request, baseURL }) => {
  await page.goto("./");
  const manifestLink = page.locator('link[rel="manifest"]');
  const scope = new URL(baseURL!).pathname;
  await expect(manifestLink).toHaveAttribute("href", scope + "manifest.webmanifest");
  const response = await request.get("./manifest.webmanifest");
  expect(response.ok()).toBe(true);
  const manifest = await response.json();
  expect(manifest).toMatchObject({ name: "Ball 60", start_url: scope, scope, display: "standalone" });
  expect(manifest.icons).toHaveLength(3);
  expect(manifest.icons.map((icon: { sizes: string; purpose?: string }) => [icon.sizes, icon.purpose]))
    .toEqual([["192x192", undefined], ["512x512", undefined], ["512x512", "maskable"]]);
  for (const icon of manifest.icons) {
    expect(icon.src).toMatch(new RegExp("^" + scope + "icons/"));
    const image = await request.get(icon.src);
    expect(image.ok()).toBe(true);
    expect(image.headers()["content-type"]).toBe("image/png");
  }
  await waitForControl(page);
  const worker = await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.ready;
    return { scope: registration.scope, script: registration.active?.scriptURL };
  });
  expect(worker).toEqual({ scope: baseURL, script: new URL("sw.js", baseURL).href });
  if (scope !== "/") {
    expect((await request.get("/sw.js")).status()).toBe(404);
    expect(await page.evaluate(async () => Boolean(await navigator.serviceWorker.getRegistration("/")))).toBe(false);
  }
});

test("reopens the text flow offline", async ({ context, page }) => {
  await context.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, options?: unknown) {
      return type.startsWith("webgl") ? null : getContext.call(this, type, options);
    } as typeof getContext;
  });
  await page.goto("./");
  await waitForControl(page);
  await page.close();
  await context.setOffline(true);
  const offline = await context.newPage();
  const response = await offline.goto("./");
  expect(response?.fromServiceWorker()).toBe(true);
  await expect(offline.locator(".ball-stage")).toHaveAttribute("data-renderer", "2d");
  await answerOffline(offline);
});

test("keeps build A if build B cannot precache", async ({ context, page, baseURL }) => {
  test.setTimeout(45_000);
  const scope = new URL(baseURL!).pathname;
  const basePath = scope.slice(0, -1);
  const buildB = await mkdtemp(join(tmpdir(), "ball60-build-b-"));
  const relativeIcon = "icons/ball-192.png";
  let serve = serveExport("out", basePath);
  let failure: "none" | "missing" | "mismatch" = "none";
  const server = createServer((request, response) => {
    if (request.url === scope + relativeIcon && failure === "missing") {
      response.writeHead(404).end();
    } else if (request.url === scope + relativeIcon && failure === "mismatch") {
      response.writeHead(200, { "Content-Type": "image/png" }).end("wrong revision");
    } else {
      serve(request, response);
    }
  });

  try {
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
    const address = server.address();
    if (typeof address !== "object" || !address) throw new Error("Fixture server is unavailable");
    const url = "http://127.0.0.1:" + address.port + scope;
    await page.goto(url);
    await waitForControl(page);

    await cp("out", buildB, { recursive: true });
    const entry = join(buildB, "index.html");
    const html = await readFile(entry, "utf8");
    await writeFile(entry, html.replace("</head>", '<meta name="test-build" content="b"></head>'));
    const iconA = await readFile(join("out", relativeIcon));
    const iconB = Buffer.concat([iconA, Buffer.of(0)]);
    await writeFile(join(buildB, relativeIcon), iconB);
    execFileSync(process.execPath, ["scripts/build-worker.mjs", buildB]);
    serve = serveExport(buildB, basePath);

    for (const fault of ["missing", "mismatch"] as const) {
      failure = fault;
      const state = await page.evaluate(async () => {
        const registration = await navigator.serviceWorker.ready;
        const outcome = new Promise<ServiceWorkerState>((resolve) => {
          registration.addEventListener("updatefound", () => {
            const candidate = registration.installing;
            candidate?.addEventListener("statechange", () => {
              if (candidate.state === "redundant" || candidate.state === "installed") resolve(candidate.state);
            });
          }, { once: true });
        });
        await registration.update();
        return outcome;
      });
      expect(state).toBe("redundant");
      await context.setOffline(true);
      await page.reload();
      await expect(page.locator('meta[name="test-build"]')).toHaveCount(0);
      await answerOffline(page);
      expect(await page.evaluate(async (path) => (await (await fetch(path)).arrayBuffer()).byteLength,
        scope + relativeIcon)).toBe(iconA.length);
      await context.setOffline(false);
      if (fault === "mismatch") {
        const recoveredWrongBytes = await page.evaluate(async (path) => {
          const name = (await caches.keys()).find((name) => name.startsWith("ball60:"));
          const cache = await caches.open(name!);
          const url = new URL(path, location.href).href;
          const original = await cache.match(url);
          if (!original) throw new Error("The working snapshot has no icon");
          await cache.delete(url);
          try {
            await fetch(url);
            return true;
          } catch {
            return false;
          } finally {
            await cache.put(url, original);
          }
        }, scope + relativeIcon);
        expect(recoveredWrongBytes).toBe(false);
      }
    }

    failure = "none";
    await page.evaluate(async () => (await navigator.serviceWorker.ready).update());
    await expect.poll(() => page.evaluate(async () =>
      (await navigator.serviceWorker.ready).waiting?.state)).toBe("installed");
    await expect(page.locator('meta[name="test-build"]')).toHaveCount(0);
    await page.close();

    const updated = await context.newPage();
    await expect(async () => {
      const response = await updated.goto(url);
      expect(response?.fromServiceWorker()).toBe(true);
      await expect(updated.locator('meta[name="test-build"]')).toHaveAttribute("content", "b", { timeout: 400 });
    }).toPass({ timeout: 10_000 });
    await waitForControl(updated);
    await context.setOffline(true);
    await updated.reload();
    await answerOffline(updated);
    expect(await updated.evaluate(async (path) => (await (await fetch(path)).arrayBuffer()).byteLength,
      scope + relativeIcon)).toBe(iconB.length);
  } finally {
    await new Promise<void>((done) => server.close(() => done()));
    await rm(buildB, { recursive: true, force: true });
  }
});

test("restores a cleared snapshot online without losing offline access", async ({ context, page }) => {
  await page.goto("./");
  await waitForControl(page);
  await page.evaluate(async () => {
    const snapshot = (await caches.keys()).find((name) => name.startsWith("ball60:"));
    if (!snapshot || !(await caches.delete(snapshot))) throw new Error("The active snapshot was not cleared");
  });
  await page.reload();
  await answerOffline(page);
  await context.setOffline(true);
  await page.reload();
  await answerOffline(page);
});
