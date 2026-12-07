/* global build */

const scope = new URL(self.registration.scope);
const prefix = "ball60:" + scope.pathname + ":";
const cacheName = prefix + build.version;
const documentURL = new URL("index.html", scope).href;
const assets = new Set(build.files.map(({ path }) => new URL(path, scope).href));

async function verify(response, revision) {
  if (!response.ok) throw new Error("Precache request failed: " + response.url);
  const bytes = await response.clone().arrayBuffer();
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const hash = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  if (hash !== revision) throw new Error("Precache revision does not match: " + response.url);
}

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    try {
      for (const { path, revision } of build.files) {
        const url = new URL(path, scope).href;
        const response = await fetch(url, { cache: "reload", redirect: "error" });
        await verify(response, revision);
        await cache.put(url, response);
      }
    } catch (error) {
      await caches.delete(cacheName);
      throw error;
    }
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names
      .filter((name) => name.startsWith(prefix) && name !== cacheName)
      .map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== scope.origin) return;
  url.search = "";
  const entry = request.mode === "navigate" && url.pathname === scope.pathname;
  const key = entry ? documentURL : url.href;
  if (!entry && !assets.has(key)) return;

  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    // Avoid mixing revisions even if browser storage has been cleared.
    return await cache.match(key) ?? Response.error();
  })());
});
