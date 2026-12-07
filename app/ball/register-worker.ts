export async function registerWorker(basePath: string): Promise<ServiceWorkerRegistration | undefined> {
  if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;

  const scope = basePath + "/";
  try {
    return await navigator.serviceWorker.register(scope + "sw.js", {
      scope,
      updateViaCache: "none",
    });
  } catch {
    // The text flow remains available when the browser blocks registration.
    return undefined;
  }
}
