import { createServer } from "node:http";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { siteFiles } from "./build-site.mjs";

const types = {
  ".html": "text/html; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".woff2": "font/woff2",
};

/**
 * @param {{ root?: string, port?: number, files?: string[] }} [options]
 * @returns {Promise<{ url: string, close: () => Promise<void> }>}
 */
export async function startServer(options = {}) {
  const root = resolve(options.root ?? ".");
  const allowed = options.files && new Set(options.files);
  const server = createServer(async (request, response) => {
    try {
      let pathname = decodeURIComponent(
        new URL(request.url, "http://127.0.0.1").pathname,
      );
      if (pathname.endsWith("/")) pathname += "index.html";
      if (allowed && !allowed.has(pathname.slice(1))) {
        response.writeHead(404).end("not found");
        return;
      }
      const target = resolve(root, `.${pathname}`);
      if (target !== root && !target.startsWith(root + sep)) {
        response.writeHead(403).end("forbidden");
        return;
      }
      const body = await readFile(target);
      const headers = {
        "content-type": types[extname(target)] ?? "application/octet-stream",
        "cache-control": "no-store",
        "content-security-policy":
          "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self'; connect-src 'none'; base-uri 'none'; form-action 'none'",
      };
      if (headers["content-type"].startsWith("video/")) {
        headers["accept-ranges"] = "bytes";
        const range = /^bytes=(\d*)-(\d*)$/i.exec(request.headers.range ?? "");
        if (range && request.method === "GET" && (range[1] || range[2])) {
          const size = body.length;
          const start = range[1]
            ? Number(range[1])
            : Math.max(0, size - Number(range[2]));
          const end =
            range[1] && range[2]
              ? Math.min(Number(range[2]), size - 1)
              : size - 1;
          if (start > end) {
            response
              .writeHead(416, {
                ...headers,
                "content-range": "bytes */" + size,
              })
              .end();
            return;
          }
          response.writeHead(206, {
            ...headers,
            "content-range": `bytes ${start}-${end}/${size}`,
            "content-length": end - start + 1,
          });
          response.end(body.subarray(start, end + 1));
          return;
        }
      }
      response.writeHead(200, { ...headers, "content-length": body.length });
      response.end(body);
    } catch {
      response.writeHead(404).end("not found");
    }
  });
  server.listen(options.port ?? 0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  const port =
    typeof address === "object" && address ? address.port : options.port;
  return {
    url: `http://127.0.0.1:${port}/`,
    close: () =>
      new Promise((resolveClose, rejectClose) =>
        server.close((error) => (error ? rejectClose(error) : resolveClose())),
      ),
  };
}

export function startDemo(port = 0) {
  return startServer({ port, files: siteFiles });
}

if (
  process.argv[1] &&
  fileURLToPath(import.meta.url) === resolve(process.argv[1])
) {
  const port = Number(process.env.PORT ?? 4173);
  try {
    const { url } = await startDemo(port);
    console.log(`Matinee demo: ${url}`);
    console.log(`Writing demo: ${url}index.html?partner&task=rewrite`);
    console.log(`Publisher example: ${url}publisher.html`);
    console.log(`Partner walkthrough: ${url}index.html?partner`);
    console.log(`Offer at the free limit: ${url}index.html?placement=limit`);
    console.log(`Campaign studio: ${url}studio.html`);
    console.log(`Cinema screening: ${url}studio.html?beta`);
    console.log("Press Ctrl+C to stop.");
  } catch (error) {
    if (error.code !== "EADDRINUSE") throw error;
    console.error(`Port ${port} is busy. Set PORT=0 to use an available port.`);
    process.exitCode = 1;
  }
}
