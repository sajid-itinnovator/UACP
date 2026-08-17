// Generic multi-gateway chat proxy. Unlike services/litellm-gateway (which is
// hardcoded to one LiteLLM instance via env vars), this service reads
// config/gateways.json at startup and can call any number of
// OpenAI-compatible gateways by id — adding a new one is a config-file edit,
// not a new service. Same enforcement shape as the other gateways: check
// delegation, call the model on ALLOW, record evidence either way.
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { appendEvidence } from "@uacp/evidence";
import { getPool, uuidv7, getProcessMetrics, withSpan } from "@uacp/shared";

const port = Number(process.env.PORT ?? 3007);
const REGISTRY_URL = process.env.REGISTRY_URL ?? "http://registry:3000";
const TELEMETRY_URL = process.env.TELEMETRY_URL ?? "http://telemetry:3004";
const CONFIG_PATH =
  process.env.GATEWAYS_CONFIG_PATH ?? join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "config", "gateways.json");
// Cold calls to a local, CPU-bound model can take a while — see the note in
// services/litellm-gateway/src/server.ts. Same reasoning applies here.
const CHAT_TIMEOUT_MS = Number(process.env.GATEWAY_CHAT_TIMEOUT_MS ?? 180_000);
const HEALTH_TIMEOUT_MS = 5_000;

// Not every governed platform speaks OpenAI's wire format. Dify and Flowise
// are agent platforms with their own request/response schemas, so the
// protocol is a per-gateway property rather than an assumption. Everything
// above this layer — delegation checks, evidence, tracing — is identical
// regardless of which one a gateway uses.
type GatewayType = "openai-compatible" | "dify" | "flowise";

const SUPPORTED_TYPES: GatewayType[] = ["openai-compatible", "dify", "flowise"];

interface GatewayConfig {
  id: string;
  displayName: string;
  type: GatewayType;
  baseUrl: string;
  apiKeyEnv: string;
  // For "openai-compatible" this is the model name sent upstream. For
  // "flowise" it is the chatflow id (Flowise routes per chatflow, not per
  // model). For "dify" it is a label only — the Dify app is determined by
  // which app-scoped API key is used, not by anything in the request body.
  defaultModel: string;
}

function loadGateways(): Map<string, GatewayConfig> {
  const raw = JSON.parse(readFileSync(CONFIG_PATH, "utf8")) as { gateways: GatewayConfig[] };
  const map = new Map<string, GatewayConfig>();
  for (const gw of raw.gateways) {
    if (!SUPPORTED_TYPES.includes(gw.type)) {
      console.warn(`model-gateway: skipping "${gw.id}" — unsupported type "${gw.type}"`);
      continue;
    }
    map.set(gw.id, gw);
  }
  return map;
}

const gateways = loadGateways();
console.log(`model-gateway: loaded ${gateways.size} gateway(s): ${[...gateways.keys()].join(", ") || "(none)"}`);

// Every gateway — config-file or console-added — becomes a real registry
// component the moment it exists, not just something this service knows how
// to call. That's what makes it show up in Registry Constellation, count
// toward Command Center's totals, and be eligible for the same
// governance/evidence/audit machinery every other platform gets.
async function registerGatewayInRegistry(gw: GatewayConfig, attempt = 1): Promise<void> {
  try {
    const response = await fetch(`${REGISTRY_URL}/v1/entries`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "MODEL",
        displayName: gw.displayName,
        platform: gw.id,
        nativePrincipal: `model-gateway:${gw.id}:${gw.defaultModel}`,
      }),
    });
    if (!response.ok) {
      console.warn(`model-gateway: failed to register "${gw.id}" in registry: HTTP ${response.status}`);
    }
  } catch (error) {
    // At container startup, registry may not be listening yet even though
    // its container has started (no shared readiness gate between
    // services) — a few short retries covers that without needing
    // depends_on: condition: service_healthy wired up for every consumer.
    if (attempt < 5) {
      setTimeout(() => void registerGatewayInRegistry(gw, attempt + 1), attempt * 2000);
      return;
    }
    console.warn(`model-gateway: failed to register "${gw.id}" in registry after ${attempt} attempts: ${error instanceof Error ? error.message : String(error)}`);
  }
}

for (const gw of gateways.values()) {
  void registerGatewayInRegistry(gw);
}

// Gateways added via POST /v1/gateways (the console's "Add Gateway" form)
// live here, in memory, for the life of this process — not written back to
// config/gateways.json, so an API key pasted into the console never lands
// in a git-tracked file. They don't survive a restart; promote a gateway
// worth keeping to config/gateways.json (+ a real env var) by hand.
const runtimeApiKeys = new Map<string, string>();

function apiKeyFor(gw: GatewayConfig): string | undefined {
  return runtimeApiKeys.get(gw.id) ?? process.env[gw.apiKeyEnv];
}

interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

interface ChatCall {
  gatewayId: string;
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

interface ChatResult {
  text: string;
  model: string;
  usage: unknown;
}

/** Neither Dify nor Flowise takes a message array — both take a single
 *  question string, so collapse the conversation down to the last user turn. */
function lastUserMessage(messages: ChatMessage[]): string {
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i]!.role === "user") return messages[i]!.content;
  }
  return messages[messages.length - 1]?.content ?? "";
}

async function callGateway(gw: GatewayConfig, messages: ChatMessage[]): Promise<ChatResult> {
  const apiKey = apiKeyFor(gw);
  if (!apiKey) {
    throw new Error(`${gw.apiKeyEnv} is not set for gateway "${gw.id}"`);
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), CHAT_TIMEOUT_MS);
  try {
    switch (gw.type) {
      case "dify":
        return await callDify(gw, messages, apiKey, controller.signal);
      case "flowise":
        return await callFlowise(gw, messages, apiKey, controller.signal);
      default:
        return await callOpenAiCompatible(gw, messages, apiKey, controller.signal);
    }
  } finally {
    clearTimeout(timeout);
  }
}

async function callOpenAiCompatible(gw: GatewayConfig, messages: ChatMessage[], apiKey: string, signal: AbortSignal): Promise<ChatResult> {
  const response = await fetch(`${gw.baseUrl}/v1/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ model: gw.defaultModel, messages }),
    signal,
  });
  if (!response.ok) {
    const errorText = await response.text().catch(() => "");
    throw new Error(`${gw.id} ${response.status}: ${errorText}`);
  }
  const data = (await response.json()) as {
    model: string;
    choices: { message: { content: string } }[];
    usage?: unknown;
  };
  return { text: data.choices[0]?.message.content ?? "", model: data.model, usage: data.usage };
}

// Dify's app API: POST /v1/chat-messages, keyed by an app-scoped key.
// `blocking` response_mode so we get one JSON body rather than SSE.
async function callDify(gw: GatewayConfig, messages: ChatMessage[], apiKey: string, signal: AbortSignal): Promise<ChatResult> {
  const response = await fetch(`${gw.baseUrl}/v1/chat-messages`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      inputs: {},
      query: lastUserMessage(messages),
      response_mode: "blocking",
      user: "uacp-model-gateway",
    }),
    signal,
  });
  if (!response.ok) {
    const errorText = await response.text().catch(() => "");
    throw new Error(`${gw.id} ${response.status}: ${errorText}`);
  }
  const data = (await response.json()) as {
    answer?: string;
    metadata?: { usage?: unknown };
  };
  return { text: data.answer ?? "", model: gw.defaultModel, usage: data.metadata?.usage };
}

// Flowise routes per chatflow: POST /api/v1/prediction/{chatflowId}, where
// the chatflow id comes from this gateway's `defaultModel`.
async function callFlowise(gw: GatewayConfig, messages: ChatMessage[], apiKey: string, signal: AbortSignal): Promise<ChatResult> {
  const response = await fetch(`${gw.baseUrl}/api/v1/prediction/${encodeURIComponent(gw.defaultModel)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ question: lastUserMessage(messages) }),
    signal,
  });
  if (!response.ok) {
    const errorText = await response.text().catch(() => "");
    throw new Error(`${gw.id} ${response.status}: ${errorText}`);
  }
  const data = (await response.json()) as { text?: string; json?: unknown };
  return { text: data.text ?? (typeof data.json === "string" ? data.json : JSON.stringify(data.json ?? "")), model: gw.defaultModel, usage: undefined };
}

interface GatewayHealth {
  id: string;
  displayName: string;
  status: "ok" | "degraded" | "down";
  reachable: boolean;
  latencyMs: number | null;
  model: string;
  error?: string;
}

async function checkGatewayHealth(gw: GatewayConfig): Promise<GatewayHealth> {
  const base = { id: gw.id, displayName: gw.displayName, model: gw.defaultModel };
  const apiKey = apiKeyFor(gw);
  if (!apiKey) {
    return { ...base, status: "down", reachable: false, latencyMs: null, error: `${gw.apiKeyEnv} is not set` };
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), HEALTH_TIMEOUT_MS);
  const start = performance.now();
  try {
    // Each protocol needs its own cheap, side-effect-free reachability probe:
    //   openai-compatible -> /v1/models, part of the OpenAI surface itself.
    //   dify              -> /v1/parameters, app metadata for the key's app.
    //   flowise           -> /api/v1/ping, liveness independent of any chatflow.
    const probeUrl =
      gw.type === "dify" ? `${gw.baseUrl}/v1/parameters`
      : gw.type === "flowise" ? `${gw.baseUrl}/api/v1/ping`
      : `${gw.baseUrl}/v1/models`;
    const response = await fetch(probeUrl, {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: controller.signal,
    });
    const latencyMs = Math.round(performance.now() - start);
    if (!response.ok) {
      return { ...base, status: "down", reachable: false, latencyMs, error: `HTTP ${response.status}` };
    }
    return { ...base, status: latencyMs > 1000 ? "degraded" : "ok", reachable: true, latencyMs };
  } catch (error) {
    return {
      ...base,
      status: "down",
      reachable: false,
      latencyMs: Math.round(performance.now() - start),
      error: error instanceof Error ? error.message : String(error),
    };
  } finally {
    clearTimeout(timeout);
  }
}

const server = createServer(async (request, response) => {
  response.setHeader("Access-Control-Allow-Origin", "*");
  const url = new URL(request.url ?? "/", "http://internal");

  if (request.method === "GET" && url.pathname === "/health") return json(response, 200, { status: "ok" });
  if (request.method === "GET" && url.pathname === "/v1/metrics") return json(response, 200, await getProcessMetrics());

  if (request.method === "GET" && url.pathname === "/v1/gateways") {
    return json(response, 200, {
      gateways: [...gateways.values()].map((gw) => ({
        id: gw.id,
        displayName: gw.displayName,
        model: gw.defaultModel,
        runtime: runtimeApiKeys.has(gw.id),
      })),
    });
  }

  if (request.method === "POST" && url.pathname === "/v1/gateways") {
    try {
      const payload = (await body(request)) as unknown as {
        id?: string; displayName?: string; baseUrl?: string; apiKey?: string; defaultModel?: string;
      };
      const { id, displayName, baseUrl, apiKey, defaultModel } = payload;
      if (!id || !displayName || !baseUrl || !apiKey || !defaultModel) {
        return json(response, 400, { error: "id, displayName, baseUrl, apiKey, and defaultModel are required" });
      }
      if (gateways.has(id)) {
        return json(response, 409, { error: `Gateway "${id}" already exists` });
      }
      const gw: GatewayConfig = { id, displayName, type: "openai-compatible", baseUrl, apiKeyEnv: `__runtime_${id}__`, defaultModel };
      gateways.set(id, gw);
      runtimeApiKeys.set(id, apiKey);
      console.log(`model-gateway: added runtime gateway "${id}" (${baseUrl})`);
      void registerGatewayInRegistry(gw);
      return json(response, 201, { id: gw.id, displayName: gw.displayName, model: gw.defaultModel, runtime: true });
    } catch (error) {
      return json(response, 500, { error: error instanceof Error ? error.message : String(error) });
    }
  }

  const healthMatch = url.pathname.match(/^\/v1\/gateways\/([^/]+)\/health$/);
  if (request.method === "GET" && healthMatch) {
    const gw = gateways.get(healthMatch[1] as string);
    if (!gw) return json(response, 404, { error: `Unknown gateway: ${healthMatch[1]}` });
    return json(response, 200, await checkGatewayHealth(gw));
  }

  if (request.method !== "POST" || url.pathname !== "/v1/chat") return json(response, 404, { error: "Not found" });

  try {
    const call = await body(request);
    if (!call.gatewayId || !call.entryId || !call.principalId || !call.agentName || !Array.isArray(call.messages)) {
      return json(response, 400, { error: "gatewayId, entryId, principalId, agentName, and messages are required" });
    }
    const gw = gateways.get(call.gatewayId);
    if (!gw) return json(response, 400, { error: `Unknown gateway: ${call.gatewayId}` });

    const traceId = uuidv7();
    const spanCtx = { traceId, platform: gw.id, entryId: call.entryId };
    const decision = (await withSpan(TELEMETRY_URL, { ...spanCtx, name: "delegation-check" }, () => hasActiveDelegation(call)))
      ? "ALLOW" : "DENY";
    const decisionId = uuidv7();
    const now = new Date().toISOString();

    if (decision === "DENY") {
      const evidence = await appendEvidence(getPool(), {
        eventId: uuidv7(), eventType: "POLICY_DECISION", occurredAt: now, recordedAt: now,
        platform: gw.id, entryId: call.entryId, principalId: call.principalId,
        delegationId: call.delegationId ?? null, decisionId, traceId,
        body: { controlId: "UACP-PG-03", decision, enforcementPoint: "model-gateway", agentName: call.agentName, dataClasses: call.dataClasses ?? [], traceId },
      });
      return json(response, 403, { decision, decisionId, traceId, executed: false, reason: "No active delegation", evidence: { ...evidence, seq: evidence.seq.toString() } });
    }

    let result: ChatResult;
    try {
      result = await withSpan(TELEMETRY_URL, { ...spanCtx, name: "llm-call", attributes: { model: gw.defaultModel } }, () => callGateway(gw, call.messages));
    } catch (error) {
      const evidence = await appendEvidence(getPool(), {
        eventId: uuidv7(), eventType: "POLICY_DECISION", occurredAt: now, recordedAt: now,
        platform: gw.id, entryId: call.entryId, principalId: call.principalId,
        delegationId: call.delegationId ?? null, decisionId, traceId,
        body: { controlId: "UACP-PG-03", decision, enforcementPoint: "model-gateway", agentName: call.agentName, dataClasses: call.dataClasses ?? [], traceId, executed: false, error: error instanceof Error ? error.message : String(error) },
      });
      return json(response, 502, { decision, decisionId, traceId, executed: false, error: error instanceof Error ? error.message : String(error), evidence: { ...evidence, seq: evidence.seq.toString() } });
    }

    const evidence = await appendEvidence(getPool(), {
      eventId: uuidv7(), eventType: "POLICY_DECISION", occurredAt: now, recordedAt: now,
      platform: gw.id, entryId: call.entryId, principalId: call.principalId,
      delegationId: call.delegationId ?? null, decisionId, traceId,
      body: { controlId: "UACP-PG-03", decision, enforcementPoint: "model-gateway", agentName: call.agentName, dataClasses: call.dataClasses ?? [], traceId, model: result.model, usage: result.usage },
    });
    return json(response, 200, { decision, decisionId, traceId, executed: true, result: result.text, model: result.model, usage: result.usage, evidence: { ...evidence, seq: evidence.seq.toString() } });
  } catch (error) {
    return json(response, 500, { error: error instanceof Error ? error.message : String(error) });
  }
});

server.listen(port, () => console.log(`model-gateway listening on port ${port}`));
