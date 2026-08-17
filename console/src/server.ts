import { createServer, request as httpRequest } from "node:http";
import { readFile } from "node:fs/promises";
import { dirname, join, extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { fork } from "node:child_process";
import { existsSync } from "node:fs";
import { startDbServer, loadEnv } from "../../packages/shared/src/index.js";

loadEnv();

const root = dirname(fileURLToPath(import.meta.url));
const publicDir = resolve(root, "..", "public");
const distDir = resolve(root, "..", "dist");
const port = Number(process.env.PORT ?? 3000);

// Check if we're in production (dist folder exists)
const isProduction = process.env.NODE_ENV === "production" || existsSync(distDir);
const serveDir = existsSync(distDir) ? distDir : publicDir;

// Start central database server first
await startDbServer(3009);

// Common environment variables passed to all child microservices
const COMMON_CHILD_ENV = {
  ...process.env,
  DATABASE_URL: process.env.DATABASE_URL || "postgres://postgres:postgres@127.0.0.1:5432/uacp",
  REGISTRY_URL: process.env.REGISTRY_URL || "http://127.0.0.1:3010",
  POLICY_URL: process.env.POLICY_URL || "http://127.0.0.1:3011",
  EVIDENCE_URL: process.env.EVIDENCE_URL || "http://127.0.0.1:3012",
  GATEWAY_URL: process.env.GATEWAY_URL || "http://127.0.0.1:3013",
  TELEMETRY_URL: process.env.TELEMETRY_URL || "http://127.0.0.1:3014",
  LITELLM_GATEWAY_URL: process.env.LITELLM_GATEWAY_URL || "http://127.0.0.1:3016",
  MODEL_GATEWAY_URL: process.env.MODEL_GATEWAY_URL || "http://127.0.0.1:3017",
  LITELLM_URL: process.env.LITELLM_URL || "http://127.0.0.1:3016",
};

// Internal service ports if not provided externally
const INTERNAL_SERVICE_PORTS: Record<string, number> = {
  registry: 3010,
  policy: 3011,
  evidence: 3012,
  gateway: 3013,
  telemetry: 3014,
  litellm: 3016,
  "model-gateway": 3017,
};

const SERVICE_PATHS: Record<string, string> = {
  registry: "../../services/registry/src/server.ts",
  policy: "../../services/policy/src/server.ts",
  evidence: "../../services/evidence/src/server.ts",
  gateway: "../../services/gateway/src/server.ts",
  telemetry: "../../services/telemetry/src/server.ts",
  litellm: "../../services/litellm-gateway/src/server.ts",
  "model-gateway": "../../services/model-gateway/src/server.ts",
};

// Start local internal instances of services if not remote
for (const [service, internalPort] of Object.entries(INTERNAL_SERVICE_PORTS)) {
  const envVarName = `${service.toUpperCase().replace(/-/g, "_")}_URL`;
  if (!process.env[envVarName]) {
    const servicePath = resolve(root, SERVICE_PATHS[service]);
    if (existsSync(servicePath)) {
      try {
        fork(servicePath, [], {
          env: { ...COMMON_CHILD_ENV, PORT: String(internalPort) },
          execArgv: ["--import", "tsx"],
        });
        console.log(`Started internal ${service} service on port ${internalPort}`);
      } catch (err) {
        console.warn(`Failed to fork ${service}:`, err);
      }
    }
  }
}

// Backend service targets
const API_PROXY_TARGETS: Record<string, string> = {
  registry: process.env.REGISTRY_URL ?? `http://127.0.0.1:${INTERNAL_SERVICE_PORTS.registry}`,
  policy: process.env.POLICY_URL ?? `http://127.0.0.1:${INTERNAL_SERVICE_PORTS.policy}`,
  evidence: process.env.EVIDENCE_URL ?? `http://127.0.0.1:${INTERNAL_SERVICE_PORTS.evidence}`,
  gateway: process.env.GATEWAY_URL ?? `http://127.0.0.1:${INTERNAL_SERVICE_PORTS.gateway}`,
  telemetry: process.env.TELEMETRY_URL ?? `http://127.0.0.1:${INTERNAL_SERVICE_PORTS.telemetry}`,
  litellm: process.env.LITELLM_GATEWAY_URL ?? `http://127.0.0.1:${INTERNAL_SERVICE_PORTS.litellm}`,
  "model-gateway": process.env.MODEL_GATEWAY_URL ?? `http://127.0.0.1:${INTERNAL_SERVICE_PORTS["model-gateway"]}`,
};

// Run discovery after internal services have booted up
setTimeout(() => {
  const discoverPath = resolve(root, "../../services/registry/src/cli/discover.ts");
  if (existsSync(discoverPath)) {
    try {
      fork(discoverPath, [], {
        env: { ...COMMON_CHILD_ENV },
        execArgv: ["--import", "tsx"],
      });
      console.log("Triggered initial platform discovery");
    } catch (err) {
      console.warn("Failed to run initial discovery:", err);
    }
  }
}, 3000);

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
  response.setHeader("Access-Control-Allow-Origin", "*");
  response.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  response.setHeader("Access-Control-Allow-Headers", "Content-Type");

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

  // Verification endpoint
  if (request.url === "/verify") {
    const checks = [
      { name: "console health", url: `http://127.0.0.1:${port}/health` },
      { name: "registry health", url: `${API_PROXY_TARGETS.registry}/health` },
      { name: "policy health", url: `${API_PROXY_TARGETS.policy}/health` },
      { name: "evidence health", url: `${API_PROXY_TARGETS.evidence}/health` },
      { name: "gateway health", url: `${API_PROXY_TARGETS.gateway}/health` },
      { name: "telemetry health", url: `${API_PROXY_TARGETS.telemetry}/health` },
      { name: "litellm health", url: `${API_PROXY_TARGETS.litellm}/health` },
      { name: "model-gateway health", url: `${API_PROXY_TARGETS["model-gateway"]}/health` },
      { name: "registry entries API", url: `${API_PROXY_TARGETS.registry}/v1/entries` },
      { name: "registry coverage API", url: `${API_PROXY_TARGETS.registry}/v1/coverage` },
      { name: "registry blind-spots API", url: `${API_PROXY_TARGETS.registry}/v1/blind-spots` },
      { name: "evidence API", url: `${API_PROXY_TARGETS.evidence}/v1/evidence` },
    ];

    const results: Array<{ name: string; status: string; ok: boolean }> = [];
    let allOk = true;

    for (const check of checks) {
      try {
        const res = await fetch(check.url);
        const ok = res.ok;
        if (!ok) allOk = false;
        results.push({ name: check.name, status: `HTTP ${res.status}`, ok });
      } catch (err) {
        allOk = false;
        const errMsg = err instanceof Error ? err.message : "Failed";
        results.push({ name: check.name, status: errMsg, ok: false });
      }
    }

    response.writeHead(allOk ? 200 : 503, { "Content-Type": "application/json" });
    response.end(JSON.stringify({ status: allOk ? "ok" : "degraded", results }, null, 2));
    return;
  }

  const requestUrl = new URL(request.url ?? "/", "http://internal");

  // Handle direct /v1/* requests by routing to registry or evidence
  let proxyTarget: string | null = null;
  let targetPath = requestUrl.pathname + requestUrl.search;

  const apiMatch = requestUrl.pathname.match(/^\/api\/([^/]+)(\/.*)?$/);
  if (apiMatch) {
    const [, service, rest] = apiMatch;
    proxyTarget = API_PROXY_TARGETS[service] || null;
    targetPath = (rest || "/") + requestUrl.search;
  } else if (requestUrl.pathname.startsWith("/v1/evidence")) {
    proxyTarget = API_PROXY_TARGETS.evidence;
  } else if (requestUrl.pathname.startsWith("/v1/")) {
    proxyTarget = API_PROXY_TARGETS.registry;
  }

  if (proxyTarget) {
    const targetUrl = new URL(targetPath, proxyTarget);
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
      response.end(JSON.stringify({ error: `Upstream unreachable: ${err.message}` }));
    });
    request.pipe(proxyReq);
    return;
  }

  // Serve static files
  let filePath = request.url?.split("?")[0] || "/";
  if (filePath === "/") filePath = "/index.html";

  filePath = filePath.replace(/^\//, "");
  const fullPath = resolve(serveDir, filePath);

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
  } catch {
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
}).listen(port, "0.0.0.0", () => console.log(`UACP console listening on http://0.0.0.0:${port} (${isProduction ? "production" : "development"})`));
