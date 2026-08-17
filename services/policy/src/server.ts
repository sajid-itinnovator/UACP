// Policy service HTTP server
import { createServer, type IncomingMessage } from "node:http";
import { compilePolicyBundle } from "../../../packages/policy/src/compile.js";
import { pushPolicy } from "../../../packages/policy/src/push.js";
import { attest } from "../../../packages/policy/src/attest.js";
import type { PolicyBundleInput } from "../../../packages/policy/src/types.js";
import { getPool, getProcessMetrics } from "@uacp/shared";
import { createHash } from "node:crypto";

const PORT = process.env.PORT || 3001;

// Helper to parse JSON body
function parseJsonBody(request: IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    let body = "";
    request.on("data", (chunk: Buffer) => {
      body += chunk.toString();
    });
    request.on("end", () => {
      try {
        resolve(JSON.parse(body));
      } catch (err) {
        reject(err);
      }
    });
  });
}

const server = createServer(async (request, response) => {
  // Set CORS headers for demo
  response.setHeader("Access-Control-Allow-Origin", "*");
  response.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  response.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (request.method === "OPTIONS") {
    response.writeHead(204);
    response.end();
    return;
  }

  // Compile endpoint
  if (request.method === "POST" && request.url === "/compile") {
    try {
      const body = await parseJsonBody(request);
      if (!body || typeof body !== "object" || !("version" in body) || !("controlIds" in body) || !("policies" in body)) {
        response.writeHead(400, { "Content-Type": "application/json" });
        response.end(JSON.stringify({ error: "Invalid policy bundle input" }));
        return;
      }

      const bundle = body as PolicyBundleInput;
      const result = await compilePolicyBundle(bundle);

      await getPool().query(
        `INSERT INTO policy_bundle (bundle_version, source_commit, signature, control_ids, published_at, published_by)
         VALUES ($1, $2, $3, $4, now(), $5)
         ON CONFLICT (bundle_version) DO UPDATE SET control_ids = EXCLUDED.control_ids, published_at = EXCLUDED.published_at`,
        [bundle.version, `demo:${bundle.version}`, "demo-unsigned", bundle.controlIds, "demo-governance"],
      );

      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(JSON.stringify(result));
      return;
    } catch (err) {
      console.error("Error in /compile:", err);
      response.writeHead(500, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ error: "Internal server error" }));
      return;
    }
  }

  // Push endpoint
  if (request.method === "POST" && request.url === "/push") {
    try {
      const body = await parseJsonBody(request);
      if (!body || typeof body !== "object") throw new Error("Policy artifact is required");
      const artifact = body as { version?: string; platform?: string; lossReport?: unknown[] };
      const result = await pushPolicy(artifact);
      const platform = artifact.platform ?? "bedrock";
      const version = artifact.version ?? "demo-unversioned";
      const hash = createHash("sha256").update(JSON.stringify(artifact)).digest();
      await getPool().query(
        `INSERT INTO policy_deployment (bundle_version, platform, artifact_hash, loss_report, state, pushed_at)
         VALUES ($1, $2, $3, $4, $5, now())
         ON CONFLICT (bundle_version, platform) DO UPDATE
           SET artifact_hash = EXCLUDED.artifact_hash, loss_report = EXCLUDED.loss_report,
               state = EXCLUDED.state, pushed_at = EXCLUDED.pushed_at`,
        [version, platform, hash, JSON.stringify(artifact.lossReport ?? []), result.status],
      );

      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(JSON.stringify(result));
      return;
    } catch (err) {
      console.error("Error in /push:", err);
      response.writeHead(500, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ error: "Internal server error" }));
      return;
    }
  }

  // Attest endpoint
  if (request.method === "POST" && request.url === "/attest") {
    try {
      const result = await attest();

      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(JSON.stringify(result));
      return;
    } catch (err) {
      console.error("Error in /attest:", err);
      response.writeHead(500, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ error: "Internal server error" }));
      return;
    }
  }

  // Health check
  if (request.method === "GET" && request.url === "/deployments") {
    try {
      const { rows } = await getPool().query(`SELECT bundle_version, platform, encode(artifact_hash, 'hex') AS artifact_hash, loss_report, state, pushed_at, last_attested_at, attestation_state FROM policy_deployment ORDER BY pushed_at DESC NULLS LAST`);
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ deployments: rows }));
      return;
    } catch (err) {
      response.writeHead(500, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
      return;
    }
  }

  if (request.method === "GET" && request.url === "/health") {
    response.writeHead(200, { "Content-Type": "application/json" });
    response.end(JSON.stringify({ status: "ok" }));
    return;
  }

  if (request.method === "GET" && request.url === "/v1/metrics") {
    response.writeHead(200, { "Content-Type": "application/json" });
    response.end(JSON.stringify(await getProcessMetrics()));
    return;
  }

  // Not found
  response.writeHead(404, { "Content-Type": "application/json" });
  response.end(JSON.stringify({ error: "Not found" }));
});

server.listen(PORT, () => {
  console.log(`Policy service listening on port ${PORT}`);
});
