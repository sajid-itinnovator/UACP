import { createServer, type IncomingMessage } from "node:http";
import { createHash } from "node:crypto";
import { getPool, getProcessMetrics } from "@uacp/shared";
import { hashPlatformRef } from "@uacp/adapter-framework";
import { findByEntryId, findByPlatformRefHash, createEntry, setOwnerIfUnset } from "./repo.js";
import { listOpenFindings } from "./findings.js";

const port = Number(process.env.PORT ?? 3000);
const json = (response: import("node:http").ServerResponse, status: number, body: unknown) => {
  response.writeHead(status, { "Content-Type": "application/json" });
  response.end(JSON.stringify(body));
};

function parseJsonBody(request: IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    let text = "";
    request.on("data", (chunk: Buffer) => { text += chunk.toString(); });
    request.on("end", () => {
      try { resolve(JSON.parse(text)); } catch (error) { reject(error); }
    });
  });
}

const server = createServer(async (request, response) => {
  response.setHeader("Access-Control-Allow-Origin", "*");
  if (request.method !== "GET" && request.method !== "POST") return json(response, 405, { error: "Method not allowed" });
  const url = new URL(request.url ?? "/", `http://${request.headers.host ?? "localhost"}`);
  const pool = getPool();
  try {
    if (url.pathname === "/health") return json(response, 200, { status: "ok" });
    if (url.pathname === "/v1/metrics") return json(response, 200, await getProcessMetrics());

    // Self-registration for anything added outside the adapter/discover
    // pipeline — e.g. a gateway added through the console's "Add Gateway"
    // form. Idempotent on (platform, nativePrincipal): calling it again for
    // the same gateway returns the existing entry rather than erroring.
    if (request.method === "POST" && url.pathname === "/v1/entries") {
      const payload = (await parseJsonBody(request)) as {
        kind?: string; displayName?: string; platform?: string; nativePrincipal?: string;
        ownerHint?: string; dataClasses?: string[]; resourceRefs?: string[];
      };
      const { kind, displayName, platform, nativePrincipal, ownerHint, dataClasses, resourceRefs } = payload;
      if (!kind || !displayName || !platform || !nativePrincipal) {
        return json(response, 400, { error: "kind, displayName, platform, and nativePrincipal are required" });
      }
      const platformRefHashHex = hashPlatformRef(nativePrincipal);
      let entry = await findByPlatformRefHash(pool, platform, platformRefHashHex);
      if (!entry) {
        entry = await createEntry(pool, {
          kind: kind as never,
          displayName,
          platform,
          platformRef: { id: nativePrincipal },
          platformRefHashHex,
          nativePrincipal,
          dataClasses: dataClasses ?? [],
          resourceRefs: resourceRefs ?? [],
          firstSeenAt: new Date().toISOString(),
          origin: "SUBMITTED",
        });
      }
      if (ownerHint && !entry.ownerPrincipal) await setOwnerIfUnset(pool, entry.entryId, ownerHint);
      return json(response, 201, entry);
    }
    if (request.method !== "GET") return json(response, 405, { error: "Method not allowed" });
    if (url.pathname === "/v1/entries") {
      const { rows } = await pool.query(`SELECT entry_id, kind, display_name, platform, platform_ref, owner_principal, risk_tier, lifecycle_state, origin, data_classes, principal_id, first_seen_at, last_seen_at FROM registry_entry ORDER BY platform, display_name`);
      return json(response, 200, { entries: rows });
    }
    if (url.pathname.startsWith("/v1/entries/")) {
      const entry = await findByEntryId(pool, decodeURIComponent(url.pathname.slice("/v1/entries/".length)));
      return entry ? json(response, 200, entry) : json(response, 404, { error: "Entry not found" });
    }
    if (url.pathname === "/v1/findings") return json(response, 200, { findings: await listOpenFindings(pool) });
    if (url.pathname === "/v1/blind-spots") {
      const { rows } = await pool.query(`SELECT DISTINCT ON (platform) platform, scanned_at, scanned_scopes, skipped_scopes FROM blind_spot_report ORDER BY platform, scanned_at DESC`);
      return json(response, 200, { blindSpots: rows });
    }
    if (url.pathname === "/v1/coverage") {
      const { rows } = await pool.query(`SELECT r.platform, count(*)::int AS active_entries, count(DISTINCT t.entry_id)::int AS entries_with_telemetry, CASE WHEN count(*) = 0 THEN 0 ELSE round(100.0 * count(DISTINCT t.entry_id) / count(*), 1) END AS telemetry_coverage_percent FROM registry_entry r LEFT JOIN telemetry_span t ON t.entry_id = r.entry_id AND t.received_at >= now() - interval '24 hours' WHERE r.lifecycle_state IN ('ACTIVE', 'APPROVED') GROUP BY r.platform ORDER BY r.platform`);
      return json(response, 200, { coverage: rows, caveat: "Unknown telemetry spans are retained as discovery signals but cannot count toward registered-entry coverage." });
    }
    if (url.pathname === "/v1/evidence") {
      const dataClass = url.searchParams.get("dataClass");
      const { rows } = await pool.query(
        `SELECT event_id, event_type, occurred_at, platform, entry_id, principal_id, delegation_id, decision_id, body, link_confidence,
                seq::text AS seq, encode(hash, 'hex') AS hash, encode(prev_hash, 'hex') AS prev_hash
         FROM evidence_record WHERE ($1::text IS NULL OR body->'dataClasses' ? $1)
         ORDER BY occurred_at DESC LIMIT 500`, [dataClass],
      );
      return json(response, 200, { records: rows, coverageCaveat: "Copilot Studio activity is detective-only and may be incomplete." });
    }
    if (url.pathname === "/v1/evidence/export") {
      const { rows } = await pool.query(`SELECT * FROM evidence_record ORDER BY platform, occurred_at, seq`);
      const archive = { exportedAt: new Date().toISOString(), records: rows };
      response.setHeader("Content-Disposition", "attachment; filename=uacp-evidence-export.json");
      return json(response, 200, { archive, sha256: createHash("sha256").update(JSON.stringify(archive)).digest("hex") });
    }
    if (url.pathname === "/v1/policy-deployments") {
      const { rows } = await pool.query(`SELECT bundle_version, platform, encode(artifact_hash, 'hex') AS artifact_hash, loss_report, state, pushed_at, last_attested_at, attestation_state FROM policy_deployment ORDER BY pushed_at DESC NULLS LAST`);
      return json(response, 200, { deployments: rows });
    }
    return json(response, 404, { error: "Not found" });
  } catch (error) {
    return json(response, 500, { error: error instanceof Error ? error.message : String(error) });
  }
});

server.listen(port, () => console.log(`Registry service listening on port ${port}`));
