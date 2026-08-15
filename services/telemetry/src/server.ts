import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { getPool, getProcessMetrics, type TraceSpanInput } from "@uacp/shared";

const port = Number(process.env.PORT ?? 3004);
interface SpanInput { spanId: string; platform: string; nativePrincipal: string; attributes?: Record<string, unknown>; }
const json = (res: ServerResponse, code: number, data: unknown) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.writeHead(code, { "Content-Type": "application/json" });
  res.end(JSON.stringify(data));
};
function readBody<T>(req: IncomingMessage): Promise<T> {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (c: Buffer) => { raw += c; });
    req.on("end", () => { try { resolve(JSON.parse(raw) as T); } catch (e) { reject(e); } });
  });
}

const server = createServer(async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  if (req.method === "OPTIONS") { res.writeHead(204); res.end(); return; }
  const url = new URL(req.url ?? "/", "http://internal");

  if (req.method === "GET" && url.pathname === "/health") return json(res, 200, { status: "ok" });
  if (req.method === "GET" && url.pathname === "/v1/metrics") return json(res, 200, await getProcessMetrics());

  if (req.method === "POST" && url.pathname === "/v1/spans") {
    try {
      const input = await readBody<SpanInput>(req);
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
  }

  // Real request traces (distinct from the coverage-ping spans above):
  // multiple named sub-steps sharing a trace_id, timed independently, fed
  // by services/model-gateway and services/litellm-gateway via
  // @uacp/shared's withSpan() on every real call they make.
  if (req.method === "POST" && url.pathname === "/v1/trace-spans") {
    try {
      const span = await readBody<TraceSpanInput>(req);
      if (!span.spanId || !span.traceId || !span.name || !span.platform || !span.status || !span.startTime) {
        return json(res, 400, { error: "spanId, traceId, name, platform, status, and startTime are required" });
      }
      await getPool().query(
        `INSERT INTO trace_span (span_id, trace_id, parent_span_id, name, platform, entry_id, status, start_time, duration_ms, attributes)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
         ON CONFLICT (span_id) DO NOTHING`,
        [span.spanId, span.traceId, span.parentSpanId ?? null, span.name, span.platform, span.entryId ?? null, span.status, span.startTime, span.durationMs, JSON.stringify(span.attributes ?? {})],
      );
      return json(res, 202, { accepted: true });
    } catch (error) { return json(res, 500, { error: error instanceof Error ? error.message : String(error) }); }
  }

  if (req.method === "GET" && url.pathname === "/v1/traces") {
    const platform = url.searchParams.get("platform");
    const limit = Math.min(Number(url.searchParams.get("limit") ?? 50), 200);
    const { rows } = await getPool().query(
      `SELECT
         trace_id,
         min(start_time) AS started_at,
         (extract(epoch FROM max(start_time)) * 1000 + max(duration_ms) - extract(epoch FROM min(start_time)) * 1000)::int AS total_duration_ms,
         bool_or(status = 'error') AS has_error,
         count(*)::int AS span_count,
         (array_agg(platform ORDER BY start_time))[1] AS platform,
         (array_agg(entry_id ORDER BY start_time))[1] AS entry_id,
         (array_agg(name ORDER BY start_time))[1] AS root_span_name
       FROM trace_span
       WHERE ($1::text IS NULL OR platform = $1)
       GROUP BY trace_id
       ORDER BY min(start_time) DESC
       LIMIT $2`,
      [platform, limit],
    );
    return json(res, 200, { traces: rows });
  }

  const traceMatch = url.pathname.match(/^\/v1\/traces\/([^/]+)$/);
  if (req.method === "GET" && traceMatch) {
    const { rows } = await getPool().query(
      `SELECT span_id, trace_id, parent_span_id, name, platform, entry_id, status, start_time, duration_ms, attributes
       FROM trace_span WHERE trace_id = $1 ORDER BY start_time ASC`,
      [traceMatch[1]],
    );
    return json(res, 200, { spans: rows });
  }

  return json(res, 404, { error: "Not found" });
});
server.listen(port, () => console.log(`Telemetry service listening on port ${port}`));
