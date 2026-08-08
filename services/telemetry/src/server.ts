import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { getPool } from "@uacp/shared";

const port = Number(process.env.PORT ?? 3004);
interface SpanInput { spanId: string; platform: string; nativePrincipal: string; attributes?: Record<string, unknown>; }
const json = (res: ServerResponse, code: number, data: unknown) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(JSON.stringify(data)); };
function readBody(req: IncomingMessage): Promise<SpanInput> { return new Promise((resolve, reject) => { let raw = ""; req.on("data", (c: Buffer) => { raw += c; }); req.on("end", () => { try { resolve(JSON.parse(raw) as SpanInput); } catch (e) { reject(e); } }); }); }

const server = createServer(async (req, res) => {
  if (req.method === "GET" && req.url === "/health") return json(res, 200, { status: "ok" });
  if (req.method !== "POST" || req.url !== "/v1/spans") return json(res, 404, { error: "Not found" });
  try {
    const input = await readBody(req);
    if (!input.spanId || !input.platform || !input.nativePrincipal) return json(res, 400, { error: "spanId, platform, and nativePrincipal are required" });
    const pool = getPool();
    const lookup = await pool.query<{ entry_id: string; owner_principal: string | null; risk_tier: string | null }>(
      `SELECT entry_id, owner_principal, risk_tier FROM registry_entry WHERE platform = $1 AND native_principal = $2`, [input.platform, input.nativePrincipal],
    );
    const entry = lookup.rows[0];
    const attributes = { ...input.attributes, "uacp.entry_id": entry?.entry_id ?? "unknown", "uacp.owner": entry?.owner_principal ?? "unknown", "uacp.risk_tier": entry?.risk_tier ?? "unknown", "uacp.environment": "demo", "uacp.link_confidence": entry ? 1 : 0 };
    await pool.query(`INSERT INTO telemetry_span (span_id, platform, native_principal, entry_id, attributes) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (span_id) DO UPDATE SET received_at = now(), attributes = EXCLUDED.attributes`, [input.spanId, input.platform, input.nativePrincipal, entry?.entry_id ?? null, attributes]);
    return json(res, 202, { accepted: true, attributes });
  } catch (error) { return json(res, 500, { error: error instanceof Error ? error.message : String(error) }); }
});
server.listen(port, () => console.log(`Telemetry service listening on port ${port}`));
