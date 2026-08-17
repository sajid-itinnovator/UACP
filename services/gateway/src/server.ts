import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { appendEvidence } from "@uacp/evidence";
import { getPool, uuidv7, getProcessMetrics } from "@uacp/shared";

const port = Number(process.env.PORT ?? 3003);

interface ToolCall {
  entryId: string;
  principalId: string;
  delegationId?: string;
  tool: string;
  dataClasses?: string[];
  policyVersion?: string;
}

function body(request: IncomingMessage): Promise<ToolCall> {
  return new Promise((resolve, reject) => {
    let text = "";
    request.on("data", (chunk: Buffer) => { text += chunk.toString(); });
    request.on("end", () => {
      try { resolve(JSON.parse(text) as ToolCall); } catch (error) { reject(error); }
    });
  });
}

function json(response: ServerResponse, status: number, value: unknown): void {
  response.writeHead(status, { "Content-Type": "application/json" });
  response.end(JSON.stringify(value));
}

async function hasActiveDelegation(call: ToolCall): Promise<boolean> {
  if (!call.delegationId) return false;
  const { rows } = await getPool().query(
    `SELECT 1 FROM delegation WHERE delegation_id = $1 AND agent_principal_id = $2 AND not_after > now()`,
    [call.delegationId, call.principalId],
  );
  return rows.length === 1;
}

const server = createServer(async (request, response) => {
  response.setHeader("Access-Control-Allow-Origin", "*");
  if (request.method === "GET" && request.url === "/health") return json(response, 200, { status: "ok" });
  if (request.method === "GET" && request.url === "/v1/metrics") return json(response, 200, await getProcessMetrics());
  if (request.method !== "POST" || request.url !== "/v1/tool-calls") return json(response, 404, { error: "Not found" });
  try {
    const call = await body(request);
    if (!call.entryId || !call.principalId || !call.tool) return json(response, 400, { error: "entryId, principalId, and tool are required" });
    const decision = await hasActiveDelegation(call) ? "ALLOW" : "DENY";
    const decisionId = uuidv7();
    const now = new Date().toISOString();
    const evidence = await appendEvidence(getPool(), {
      eventId: uuidv7(), eventType: "POLICY_DECISION", occurredAt: now, recordedAt: now,
      platform: "bedrock", entryId: call.entryId, principalId: call.principalId,
      delegationId: call.delegationId ?? null, decisionId,
      body: { controlId: "UACP-PG-03", decision, enforcementPoint: "bedrock-agentcore-gateway", tool: call.tool, dataClasses: call.dataClasses ?? [], policyVersion: call.policyVersion ?? "demo-v1" },
    });
    const evidenceResponse = { ...evidence, seq: evidence.seq.toString() };
    if (decision === "DENY") return json(response, 403, { decision, decisionId, executed: false, reason: "No active delegation", evidence: evidenceResponse });
    return json(response, 200, { decision, decisionId, executed: true, result: `Simulated ${call.tool} completed`, evidence: evidenceResponse });
  } catch (error) {
    return json(response, 500, { error: error instanceof Error ? error.message : String(error) });
  }
});

server.listen(port, () => console.log(`Bedrock gateway listening on port ${port}`));
