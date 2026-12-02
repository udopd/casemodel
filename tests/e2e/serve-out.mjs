import { readFile, access } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../out", import.meta.url));
try {
  await access(resolve(root, "editor/index.html"));
} catch {
  throw new Error("Static editor output is missing. Run npm run build first.");
}

const contentTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json",
  ".txt": "text/plain; charset=utf-8",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
};

const server = createServer(async (request, response) => {
  try {
    const url = new URL(request.url ?? "/", "http://127.0.0.1");
    const pathname = decodeURIComponent(url.pathname);
    const file = resolve(root, `.${pathname}`, pathname.endsWith("/") ? "index.html" : "");
    if (!file.startsWith(root + sep)) {
      response.writeHead(404).end();
      return;
    }

    const content = await readFile(file);
    response.writeHead(200, {
      "Content-Type": contentTypes[extname(file)] ?? "application/octet-stream",
    }).end(content);
  } catch {
    response.writeHead(404).end();
  }
});

server.listen(4173, "127.0.0.1");
process.once("SIGTERM", () => server.close());
