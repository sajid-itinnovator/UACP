// Evidence service HTTP server
import { createServer, type IncomingMessage } from "node:http";
import { appendEvidence, verifyChain } from "../../../packages/evidence/src/chain.js";
import { genesisHash } from "../../../packages/evidence/src/chain.js";
import type { EvidenceRecordInput } from "../../../packages/evidence/src/chain.js";
import { getPool } from "../../../packages/shared/src/index.js";
import { createHash } from "node:crypto";
import { getProcessMetrics } from "@uacp/shared";

const PORT = process.env.PORT || 3002;

// Initialize database connection pool using shared pool fallback
const pool = getPool();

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

  // Append evidence endpoint
  if (request.method === "POST" && request.url === "/append") {
    try {
      const body = await parseJsonBody(request);
      if (!body || typeof body !== "object") {
        response.writeHead(400, { "Content-Type": "application/json" });
        response.end(JSON.stringify({ error: "Invalid evidence record input" }));
        return;
      }

      const input = body as EvidenceRecordInput;
      const result = await appendEvidence(pool, input);

      response.writeHead(201, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ ...result, seq: result.seq.toString() }));
      return;
    } catch (err) {
      console.error("Error in /append:", err);
      response.writeHead(500, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ error: "Internal server error" }));
      return;
    }
  }

  // Verify chain endpoint
  if (request.method === "GET" && request.url?.startsWith("/verify")) {
    try {
      const url = new URL(request.url, `http://${request.headers.host}`);
      const platform = url.searchParams.get("platform");
      
      if (!platform) {
        response.writeHead(400, { "Content-Type": "application/json" });
        response.end(JSON.stringify({ error: "Platform parameter is required" }));
        return;
      }

      const result = await verifyChain(pool, platform);

      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(JSON.stringify({
        platform,
        valid: result.valid,
        chainLength: result.recordsChecked,
        lastVerifiedAt: new Date().toISOString(),
        brokenAtSeq: result.brokenAtSeq?.toString() ?? null,
        genesisHash: genesisHash(platform),
        reason: result.reason ?? null,
      }));
      return;
    } catch (err) {
      console.error("Error in /verify:", err);
      response.writeHead(500, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ error: "Internal server error" }));
      return;
    }
  }

  if (request.method === "GET" && (request.url?.startsWith("/query") || request.url?.startsWith("/v1/evidence"))) {
    try {
      const url = new URL(request.url, `http://${request.headers.host}`);
      const dataClass = url.searchParams.get("dataClass");
      const { rows } = await pool.query(
        `SELECT event_id, event_type, occurred_at, platform, entry_id, principal_id,
                delegation_id, decision_id, body, link_confidence
         FROM evidence_record
         WHERE ($1::text IS NULL OR body->'dataClasses' ? $1)
         ORDER BY occurred_at DESC LIMIT 500`,
        [dataClass],
      );
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ records: rows, coverageCaveat: "Copilot Studio activity is detective-only and may be incomplete." }));
      return;
    } catch (err) {
      response.writeHead(500, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
      return;
    }
  }

  if (request.method === "GET" && request.url?.startsWith("/export")) {
    try {
      const { rows } = await pool.query(`SELECT * FROM evidence_record ORDER BY platform, occurred_at, seq`);
      const archive = { exportedAt: new Date().toISOString(), records: rows };
      const sha256 = createHash("sha256").update(JSON.stringify(archive)).digest("hex");
      response.writeHead(200, { "Content-Type": "application/json", "Content-Disposition": "attachment; filename=uacp-evidence-export.json" });
      response.end(JSON.stringify({ archive, sha256 }));
      return;
    } catch (err) {
      response.writeHead(500, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
      return;
    }
  }

  // Get genesis hash endpoint
  if (request.method === "GET" && request.url?.startsWith("/genesis")) {
    try {
      const url = new URL(request.url, `http://${request.headers.host}`);
      const platform = url.searchParams.get("platform");
      
      if (!platform) {
        response.writeHead(400, { "Content-Type": "application/json" });
        response.end(JSON.stringify({ error: "Platform parameter is required" }));
        return;
      }

      const hash = genesisHash(platform);

      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ platform, hash }));
      return;
    } catch (err) {
      console.error("Error in /genesis:", err);
      response.writeHead(500, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ error: "Internal server error" }));
      return;
    }
  }

  // Health check
  if (request.method === "GET" && request.url === "/health") {
    try {
      // Test database connection
      await pool.query("SELECT 1");
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ status: "ok", database: "connected" }));
    } catch (err) {
      console.error("Health check failed:", err);
      response.writeHead(503, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ status: "error", database: "disconnected", error: err instanceof Error ? err.message : String(err) }));
    }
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

// Graceful shutdown
process.on("SIGTERM", () => {
  console.log("SIGTERM received, shutting down evidence service");
  server.close(() => {
    pool.end();
    console.log("Evidence service terminated");
  });
});

server.listen(PORT, () => {
  console.log(`Evidence service listening on port ${PORT}`);
});
