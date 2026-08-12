import { createServer, request as httpRequest } from "node:http";
import { readFile } from "node:fs/promises";
import { dirname, join, extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const publicDir = resolve(root, "..", "public");
const distDir = resolve(root, "..", "dist");
const port = Number(process.env.PORT ?? 3005);

// Check if we're in production (dist folder exists)
const isProduction = process.env.NODE_ENV === "production";
const serveDir = isProduction ? distDir : publicDir;

// Backend service targets — same mapping as console/vite.config.ts's dev-server
// proxy, but this server also has to handle it since it's what docker-compose
// actually runs (`npm run start --workspace=console`), not Vite.
const API_PROXY_TARGETS: Record<string, string> = {
  registry: process.env.REGISTRY_URL ?? "http://registry:3000",
  policy: process.env.POLICY_URL ?? "http://policy:3001",
  evidence: process.env.EVIDENCE_URL ?? "http://evidence:3002",
  gateway: process.env.GATEWAY_URL ?? "http://gateway:3003",
  telemetry: process.env.TELEMETRY_URL ?? "http://telemetry:3004",
  litellm: process.env.LITELLM_GATEWAY_URL ?? "http://litellm-gateway:3006",
  "model-gateway": process.env.MODEL_GATEWAY_URL ?? "http://model-gateway:3007",
};

const mimeTypes: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".eot": "application/vnd.ms-fontobject",
  ".map": "application/json",
};

createServer(async (request, response) => {
  // CORS headers for development
  if (!isProduction) {
    response.setHeader("Access-Control-Allow-Origin", "*");
    response.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    response.setHeader("Access-Control-Allow-Headers", "Content-Type");
  }

  if (request.method === "OPTIONS") {
    response.writeHead(204);
    response.end();
    return;
  }

  // Health check endpoint
  if (request.url === "/health") {
    response.writeHead(200, { "Content-Type": "application/json" });
    response.end(JSON.stringify({ status: "ok", mode: isProduction ? "production" : "development" }));
    return;
  }

  // Reverse-proxy /api/<service>/* to the backend service, mirroring
  // vite.config.ts's dev-server proxy so API calls also work when this
  // server is what's actually running (docker-compose, `npm run start`).
  const requestUrl = new URL(request.url ?? "/", "http://internal");
  const apiMatch = requestUrl.pathname.match(/^\/api\/([^/]+)(\/.*)?$/);
  if (apiMatch) {
    const [, service, rest] = apiMatch;
    const target = API_PROXY_TARGETS[service];
    if (!target) {
      response.writeHead(502, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ error: `Unknown backend service: ${service}` }));
      return;
    }
    const targetUrl = new URL((rest || "/") + requestUrl.search, target);
    const proxyReq = httpRequest(
      targetUrl,
      { method: request.method, headers: { ...request.headers, host: targetUrl.host } },
      (proxyRes) => {
        response.writeHead(proxyRes.statusCode ?? 502, proxyRes.headers);
        proxyRes.pipe(response);
      },
    );
    proxyReq.on("error", (err) => {
      response.writeHead(502, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ error: `Upstream ${service} unreachable: ${err.message}` }));
    });
    request.pipe(proxyReq);
    return;
  }

  // Serve static files
  let filePath = request.url?.split("?")[0] || "/";
  if (filePath === "/") filePath = "/index.html";

  // Remove leading slash
  filePath = filePath.replace(/^\//, "");
  const fullPath = resolve(serveDir, filePath);
  // Reject any path that escapes serveDir (e.g. "../../etc/passwd") before
  // touching the filesystem.
  if (fullPath !== serveDir && !fullPath.startsWith(serveDir + sep)) {
    response.writeHead(400, { "Content-Type": "application/json" });
    response.end(JSON.stringify({ error: "Invalid path" }));
    return;
  }
  const ext = extname(fullPath).toLowerCase();
  const contentType = mimeTypes[ext] || "application/octet-stream";

  try {
    const content = await readFile(fullPath);
    response.writeHead(200, { "Content-Type": contentType });
    response.end(content);
  } catch (err) {
    // For SPA routing, serve index.html for non-asset requests
    if (ext === "" || filePath === "index.html") {
      try {
        const content = await readFile(join(serveDir, "index.html"));
        response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        response.end(content);
      } catch {
        response.writeHead(404, { "Content-Type": "application/json" });
        response.end(JSON.stringify({ error: "Not found" }));
      }
    } else {
      response.writeHead(404, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ error: "Not found" }));
    }
  }
}).listen(port, () => console.log(`UACP console listening on port ${port} (${isProduction ? "production" : "development"})`));