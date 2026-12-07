import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";

const types = new Map([
  [".html", "text/html; charset=utf-8"],
  [".js", "text/javascript; charset=utf-8"],
  [".css", "text/css; charset=utf-8"],
  [".json", "application/json"],
  [".webmanifest", "application/manifest+json"],
  [".txt", "text/plain; charset=utf-8"],
  [".png", "image/png"],
  [".ico", "image/x-icon"],
  [".svg", "image/svg+xml"],
  [".woff2", "font/woff2"],
]);

/**
 * @param {string} directory
 * @param {string} basePath
 * @returns {import("node:http").RequestListener}
 */
export function serveExport(directory, basePath) {
  const root = resolve(directory);
  const scope = basePath + "/";

  return async (request, response) => {
    try {
      const pathname = decodeURIComponent(new URL(request.url ?? "/", "http://localhost").pathname);
      if (basePath && pathname === basePath) {
        response.writeHead(308, { Location: scope }).end();
        return;
      }
      if (!pathname.startsWith(scope)) {
        response.writeHead(404).end();
        return;
      }
      const relative = pathname.slice(scope.length);
      const file = resolve(root, relative.endsWith("/") || !relative ? relative + "index.html" : relative);
      if (!file.startsWith(root + sep) || !(await stat(file)).isFile()) {
        response.writeHead(404).end();
        return;
      }

      response.writeHead(200, {
        "Content-Type": types.get(extname(file)) ?? "application/octet-stream",
        "Cache-Control": "no-store",
      });
      if (request.method === "HEAD") {
        response.end();
      } else {
        createReadStream(file).on("error", (error) => response.destroy(error)).pipe(response);
      }
    } catch {
      response.writeHead(404).end();
    }
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.BALL60_EXPORT_PORT ?? 3101);
  const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
  createServer(serveExport("out", basePath)).listen(port, "127.0.0.1");
}
