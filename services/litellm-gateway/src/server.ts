// LiteLLM gateway — the one platform in this demo where "executed" means a
// real model call happened, not `Simulated ${tool} completed`ping (compare
// services/gateway/src/server.ts, the Bedrock gateway). Same enforcement
// shape as Bedrock's: check delegation, record evidence, ALLOW/DENY — the
// only difference is what happens after ALLOW.
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { appendEvidence } from "@uacp/evidence";
import { getPool, uuidv7, getProcessMetrics, withSpan } from "@uacp/shared";

const port = Number(process.env.PORT ?? 3006);
const TELEMETRY_URL = process.env.TELEMETRY_URL ?? "http://telemetry:3004";
const LITELLM_URL = process.env.LITELLM_URL ?? "http://host.docker.internal:4000";
const LITELLM_API_KEY = process.env.LITELLM_API_KEY;
const LITELLM_MODEL = process.env.LITELLM_MODEL ?? "local-qwen";
// The local model behind LiteLLM in this demo is a large CPU-bound model —
// observed ~60s for a trivial completion. A short timeout here would make
// every real call look like a broken gateway.
const LITELLM_TIMEOUT_MS = Number(process.env.LITELLM_TIMEOUT_MS ?? 180_000);

interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

interface ChatCall {
  entryId: string;
  principalId: string;
  delegationId?: string;
  agentName: string;
  messages: ChatMessage[];
  dataClasses?: string[];
}

function body(request: IncomingMessage): Promise<ChatCall> {
  return new Promise((resolve, reject) => {
    let text = "";
    request.on("data", (chunk: Buffer) => { text += chunk.toString(); });
    request.on("end", () => {
      try { resolve(JSON.parse(text) as ChatCall); } catch (error) { reject(error); }
    });
  });
}

function json(response: ServerResponse, status: number, value: unknown): void {
  response.writeHead(status, { "Content-Type": "application/json" });
  response.end(JSON.stringify(value));
}

async function hasActiveDelegation(call: ChatCall): Promise<boolean> {
  if (!call.delegationId) return false;
  const { rows } = await getPool().query(
    `SELECT 1 FROM delegation WHERE delegation_id = $1 AND agent_principal_id = $2 AND not_after > now()`,
    [call.delegationId, call.principalId],
  );
  return rows.length === 1;
}

interface LiteLLMResult {
  text: string;
  model: string;
  usage: unknown;
}

async function callLiteLLM(messages: ChatMessage[]): Promise<LiteLLMResult> {
  if (!LITELLM_API_KEY) {
    throw new Error("LITELLM_API_KEY is not set");
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), LITELLM_TIMEOUT_MS);
  try {
    const response = await fetch(`${LITELLM_URL}/v1/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${LITELLM_API_KEY}`,
      },
      body: JSON.stringify({ model: LITELLM_MODEL, messages }),
      signal: controller.signal,
    });
    if (!response.ok) {
      const errorText = await response.text().catch(() => "");
      throw new Error(`LiteLLM ${response.status}: ${errorText}`);
    }
    const data = (await response.json()) as {
      model: string;
      choices: { message: { content: string } }[];
      usage?: unknown;
    };
    const text = data.choices[0]?.message.content ?? "";
    return { text, model: data.model, usage: data.usage };
  } finally {
    clearTimeout(timeout);
  }
}

// Separate from callLiteLLM's completion timeout — this only checks the
// proxy itself is up (its own DB ping), not whether a real generation would
// succeed, so it should return in milliseconds even when the local model
// behind it is slow or busy.
const LLM_HEALTH_TIMEOUT_MS = 5_000;

interface LlmHealth {
  status: "ok" | "degraded" | "down";
  reachable: boolean;
  latencyMs: number | null;
  model: string;
  error?: string;
}

async function checkLiteLLMHealth(): Promise<LlmHealth> {
  if (!LITELLM_API_KEY) {
    return { status: "down", reachable: false, latencyMs: null, model: LITELLM_MODEL, error: "LITELLM_API_KEY is not set" };
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), LLM_HEALTH_TIMEOUT_MS);
  const start = performance.now();
  try {
    const response = await fetch(`${LITELLM_URL}/health/readiness`, {
      headers: { Authorization: `Bearer ${LITELLM_API_KEY}` },
      signal: controller.signal,
    });
    const latencyMs = Math.round(performance.now() - start);
    if (!response.ok) {
      return { status: "down", reachable: false, latencyMs, model: LITELLM_MODEL, error: `HTTP ${response.status}` };
    }
    return { status: latencyMs > 1000 ? "degraded" : "ok", reachable: true, latencyMs, model: LITELLM_MODEL };
  } catch (error) {
    return {
      status: "down",
      reachable: false,
      latencyMs: Math.round(performance.now() - start),
      model: LITELLM_MODEL,
      error: error instanceof Error ? error.message : String(error),
    };
  } finally {
    clearTimeout(timeout);
  }
}

const server = createServer(async (request, response) => {
  response.setHeader("Access-Control-Allow-Origin", "*");
  if (request.method === "GET" && request.url === "/health") return json(response, 200, { status: "ok" });
  if (request.method === "GET" && request.url === "/v1/health") return json(response, 200, await checkLiteLLMHealth());
  if (request.method === "GET" && request.url === "/v1/metrics") return json(response, 200, await getProcessMetrics());
  if (request.method !== "POST" || request.url !== "/v1/chat") return json(response, 404, { error: "Not found" });

  try {
    const call = await body(request);
    if (!call.entryId || !call.principalId || !call.agentName || !Array.isArray(call.messages)) {
      return json(response, 400, { error: "entryId, principalId, agentName, and messages are required" });
    }

    const traceId = uuidv7();
    const spanCtx = { traceId, platform: "litellm", entryId: call.entryId };
    const decision = (await withSpan(TELEMETRY_URL, { ...spanCtx, name: "delegation-check" }, () => hasActiveDelegation(call)))
      ? "ALLOW" : "DENY";
    const decisionId = uuidv7();
    const now = new Date().toISOString();

    if (decision === "DENY") {
      const evidence = await appendEvidence(getPool(), {
        eventId: uuidv7(), eventType: "POLICY_DECISION", occurredAt: now, recordedAt: now,
        platform: "litellm", entryId: call.entryId, principalId: call.principalId,
        delegationId: call.delegationId ?? null, decisionId, traceId,
        body: { controlId: "UACP-PG-03", decision, enforcementPoint: "litellm-gateway", agentName: call.agentName, dataClasses: call.dataClasses ?? [], traceId },
      });
      return json(response, 403, { decision, decisionId, traceId, executed: false, reason: "No active delegation", evidence: { ...evidence, seq: evidence.seq.toString() } });
    }

    let result: LiteLLMResult;
    try {
      result = await withSpan(TELEMETRY_URL, { ...spanCtx, name: "llm-call", attributes: { model: LITELLM_MODEL } }, () => callLiteLLM(call.messages));
    } catch (error) {
      const evidence = await appendEvidence(getPool(), {
        eventId: uuidv7(), eventType: "POLICY_DECISION", occurredAt: now, recordedAt: now,
        platform: "litellm", entryId: call.entryId, principalId: call.principalId,
        delegationId: call.delegationId ?? null, decisionId, traceId,
        body: { controlId: "UACP-PG-03", decision, enforcementPoint: "litellm-gateway", agentName: call.agentName, dataClasses: call.dataClasses ?? [], traceId, executed: false, error: error instanceof Error ? error.message : String(error) },
      });
      return json(response, 502, { decision, decisionId, traceId, executed: false, error: error instanceof Error ? error.message : String(error), evidence: { ...evidence, seq: evidence.seq.toString() } });
    }

    const evidence = await appendEvidence(getPool(), {
      eventId: uuidv7(), eventType: "POLICY_DECISION", occurredAt: now, recordedAt: now,
      platform: "litellm", entryId: call.entryId, principalId: call.principalId,
      delegationId: call.delegationId ?? null, decisionId, traceId,
      body: { controlId: "UACP-PG-03", decision, enforcementPoint: "litellm-gateway", agentName: call.agentName, dataClasses: call.dataClasses ?? [], traceId, model: result.model, usage: result.usage },
    });
    return json(response, 200, { decision, decisionId, traceId, executed: true, result: result.text, model: result.model, usage: result.usage, evidence: { ...evidence, seq: evidence.seq.toString() } });
  } catch (error) {
    return json(response, 500, { error: error instanceof Error ? error.message : String(error) });
  }
});

server.listen(port, () => console.log(`LiteLLM gateway listening on port ${port}`));
