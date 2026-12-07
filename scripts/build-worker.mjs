import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";

const output = resolve(process.argv[2] ?? "out");
const worker = await readFile(new URL("./service-worker.js", import.meta.url), "utf8");

async function listFiles(directory) {
  const entries = await readdir(join(output, directory), { withFileTypes: true });
  const files = await Promise.all(entries.map((entry) => {
    const path = directory + "/" + entry.name;
    return entry.isDirectory() ? listFiles(path) : path;
  }));
  return files.flat();
}

function revision(content) {
  return createHash("sha256").update(content).digest("hex");
}

const paths = [
  "index.html",
  "manifest.webmanifest",
  "favicon.ico",
  "icons/ball-192.png",
  "icons/ball-512.png",
  "icons/ball-maskable-512.png",
  ...await listFiles("_next/static"),
].sort();

const files = await Promise.all(paths.map(async (path) => ({
  path: path.split("/").map(encodeURIComponent).join("/"),
  revision: revision(await readFile(join(output, path))),
})));
const inventory = JSON.stringify(files);
const version = revision(worker + "\n" + inventory);
const config = "const build = " + JSON.stringify({ version, files }) + ";\n";
await writeFile(join(output, "sw.js"), config + worker);
