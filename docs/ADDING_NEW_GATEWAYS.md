# Adding New Gateways to UACP (Unified AI Control Pane)

This guide documents the architecture, end-to-end workflow, and step-by-step procedures for adding new AI Gateways and Model Endpoints to UACP.

---

## 1. Overview of Gateway Architecture in UACP

In UACP, an **AI Gateway** serves as the authoritative Policy Enforcement Point (PEP) and Evidence Generator between upstream AI agents and downstream model endpoints (LLMs, SLMs, embedding models, and tool execution engines).

```
   ┌───────────────────────┐
   │ AI Agents / Consumers │
   └───────────┬───────────┘
               │ 1. Request (with Delegation ID & Principal ID)
               ▼
┌────────────────────────────────────────────────────────┐
│               UACP AI GATEWAY LAYER                    │
│                                                        │
│  ┌───────────────────┐        ┌─────────────────────┐  │
│  │ Delegation Check  │        │ Evidence Hash-Chain │  │
│  │ (Active & Valid)  │        │ (Immutable Ledger)  │  │
│  └─────────┬─────────┘        └──────────▲──────────┘  │
│            │ 2. Evaluate Policy          │             │
│            ▼                             │ 3. Record   │
│     [ ALLOW / DENY ] ────────────────────┘    Decision │
│            │                                           │
│      (If ALLOW) 4. Proxy Execution                     │
└────────────┼───────────────────────────────────────────┘
             │
             ▼
   ┌───────────────────────┐
   │ Target LLM / Provider │
   │ (OpenAI, Bedrock, etc)│
   └───────────────────────┘
```

Every Gateway in UACP adheres to the following core invariants:
1. **Zero-Bypass Policy Enforcement**: Calls are checked against active delegations (`delegation` table) and security controls before execution.
2. **Cryptographic Hash-Chained Evidence**: Every decision (`ALLOW` or `DENY`) generates a SHA-256 hash-chained `EvidenceRecord` chained back to the platform genesis hash.
3. **Registry Constellation Visibility**: Every gateway automatically registers as an active `MODEL` or `AGENT` component in the central catalog.
4. **Health & Latency Telemetry**: Provides real-time reachability and P95 latency metrics for the Topology Map & Observability Matrix.

---

## 2. Choosing the Right Method

| Method | Best For | Restart Needed? | Persistence |
|---|---|---|---|
| **Method 1: Interactive Console UI / API** | Quick testing, local dev, zero-trust session keys | ❌ No restart required | In-Memory (Session-only) |
| **Method 2: Declarative Config (`config/gateways.json`)** | Production OpenAI-compatible gateways (Groq, vLLM, Ollama, OpenAI) | ⚠️ Gateway restart | Persistent (Version-controlled) |
| **Method 3: Dedicated Microservice Adapter** | Custom cloud gateways (AWS Bedrock, Azure Foundry, Copilot Studio, Kong) | ⚠️ Service start | Persistent (Codebase integration) |

---

## 3. Method 1: Interactive Addition via Console UI

Adding an OpenAI-compatible gateway directly via the UI takes less than a minute with zero server restarts.

### Steps:
1. Open the UACP Console at `http://localhost:3000` (or `http://localhost:3005`).
2. Navigate to **Gateway Registry** in the left sidebar.
3. Click the **"Add Gateway"** button in the top right.
4. Fill in the gateway parameters:
   - **Gateway ID**: Lowercase identifier (e.g. `groq-fast`, `ollama-local`, `vllm-prod`).
   - **Display Name**: Descriptive title (e.g. `Groq Llama 3.3 70B Fast Proxy`).
   - **Base URL**: Provider endpoint (e.g. `https://api.groq.com/openai`, `http://localhost:11434`, `https://api.openai.com`).
   - **API Key**: Provider authorization key.
   - **Default Model**: Model ID (e.g. `llama-3.3-70b-versatile`, `qwen2.5-coder:32b`, `gpt-4o`).
5. Click **"Add Gateway"**.

### Under the Hood:
- The UI dispatches `POST /api/model-gateway/v1/gateways`.
- `model-gateway` verifies endpoint reachability via `GET /v1/models`.
- Registers the new gateway in memory and automatically broadcasts it to the **Registry Constellation** (`POST /v1/entries`).

---

## 4. Method 2: Declarative Config (`config/gateways.json`)

To configure a persistent, production gateway that loads automatically on startup:

### Step 1: Add Gateway to `config/gateways.json`
Edit [`config/gateways.json`](file:///e:/AI_Projects/UACP/UACP/config/gateways.json):

```json
{
  "gateways": [
    {
      "id": "litellm",
      "displayName": "LiteLLM (local)",
      "type": "openai-compatible",
      "baseUrl": "http://host.docker.internal:4000",
      "apiKeyEnv": "LITELLM_API_KEY",
      "defaultModel": "local-qwen"
    },
    {
      "id": "groq",
      "displayName": "Groq Cloud Inference",
      "type": "openai-compatible",
      "baseUrl": "https://api.groq.com/openai",
      "apiKeyEnv": "GROQ_API_KEY",
      "defaultModel": "llama-3.3-70b-versatile"
    },
    {
      "id": "ollama",
      "displayName": "Ollama Local GPU Cluster",
      "type": "openai-compatible",
      "baseUrl": "http://127.0.0.1:11434",
      "apiKeyEnv": "OLLAMA_API_KEY",
      "defaultModel": "qwen2.5:72b"
    }
  ]
}
```

### Step 2: Set Environment Variables
Add the referenced API key environment variables to your `.env` file:
```bash
GROQ_API_KEY=gsk_your_groq_api_key_here
OLLAMA_API_KEY=ollama
```

### Step 3: Verify & Start
Start the service stack:
```bash
npm run start
```
`model-gateway` will output:
```text
model-gateway: loaded 3 gateway(s): litellm, groq, ollama
```

---

## 5. Method 3: Building a Custom Platform Gateway

When integrating a non-OpenAI-compatible AI service (e.g. AWS Bedrock AgentCore, Azure Foundry, proprietary internal proxy), create a dedicated gateway service under `services/<service-name>`.

### Standard Gateway Service Template

Create `services/<my-gateway>/src/server.ts`:

```typescript
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { appendEvidence } from "@uacp/evidence";
import { getPool, uuidv7 } from "@uacp/shared";

const port = Number(process.env.PORT ?? 3020);

interface GatewayCallRequest {
  entryId: string;
  principalId: string;
  delegationId?: string;
  prompt: string;
  dataClasses?: string[];
}

// 1. Delegation Verification
async function hasActiveDelegation(call: GatewayCallRequest): Promise<boolean> {
  if (!call.delegationId) return false;
  const { rows } = await getPool().query(
    `SELECT 1 FROM delegation 
     WHERE delegation_id = $1 
       AND agent_principal_id = $2 
       AND not_after > now()`,
    [call.delegationId, call.principalId],
  );
  return rows.length === 1;
}

const server = createServer(async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  
  // Health Probe
  if (req.method === "GET" && req.url === "/health") {
    res.writeHead(200, { "Content-Type": "application/json" });
    return res.end(JSON.stringify({ status: "ok" }));
  }

  if (req.method !== "POST" || req.url !== "/v1/execute") {
    res.writeHead(404, { "Content-Type": "application/json" });
    return res.end(JSON.stringify({ error: "Not found" }));
  }

  try {
    let bodyText = "";
    req.on("data", chunk => { bodyText += chunk.toString(); });
    req.on("end", async () => {
      const call = JSON.parse(bodyText) as GatewayCallRequest;
      const decision = (await hasActiveDelegation(call)) ? "ALLOW" : "DENY";
      const decisionId = uuidv7();
      const now = new Date().toISOString();

      // 2. Append Immutable Evidence Record
      const evidence = await appendEvidence(getPool(), {
        eventId: uuidv7(),
        eventType: "POLICY_DECISION",
        occurredAt: now,
        recordedAt: now,
        platform: "my-gateway",
        entryId: call.entryId,
        principalId: call.principalId,
        delegationId: call.delegationId ?? null,
        decisionId,
        body: {
          controlId: "UACP-PG-03",
          decision,
          enforcementPoint: "my-gateway-proxy",
          dataClasses: call.dataClasses ?? [],
        },
      });

      // 3. Return Enforcement Decision
      if (decision === "DENY") {
        res.writeHead(403, { "Content-Type": "application/json" });
        return res.end(JSON.stringify({
          decision: "DENY",
          decisionId,
          executed: false,
          reason: "No active delegation found",
          evidence: { ...evidence, seq: evidence.seq.toString() },
        }));
      }

      // 4. Downstream Provider Call
      const result = `Execution completed successfully for ${call.entryId}`;

      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({
        decision: "ALLOW",
        decisionId,
        executed: true,
        result,
        evidence: { ...evidence, seq: evidence.seq.toString() },
      }));
    });
  } catch (error) {
    res.writeHead(500, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: String(error) }));
  }
});

server.listen(port, () => console.log(`Custom gateway listening on port ${port}`));
```

---

## 6. Verification & Testing Checklist

After adding a new gateway, perform the following verifications:

### 1. Health Probe Verification
```bash
# For model-gateway managed gateways:
curl http://localhost:3007/v1/gateways/<gateway-id>/health

# Expected response:
# {"id":"<gateway-id>","displayName":"...","status":"ok","reachable":true,"latencyMs":24}
```

### 2. Registry Constellation Presence
```bash
curl http://localhost:3010/v1/entries?kind=MODEL

# Verify your gateway appears with platform="<gateway-id>"
```

### 3. Policy Decision & Evidence Test
Execute a test chat request:
```bash
curl -X POST http://localhost:3007/v1/chat \
  -H "Content-Type: application/json" \
  -d '{
    "gatewayId": "<gateway-id>",
    "entryId": "test-agent-01",
    "principalId": "principal-test",
    "agentName": "test-agent",
    "messages": [{"role": "user", "content": "Hello world"}]
  }'
```
- If no delegation is provided, it returns **`403 Forbidden`** with policy decision evidence recorded in the ledger.
- If an active delegation exists, it executes and returns **`200 OK`** with model response and hash-chained evidence.

### 4. UI Dashboard Inspection
- **Gateway Registry**: Check that status displays `Connected (Healthy)` with live P95 latency.
- **Topology Map**: Confirm the gateway node appears in **Tier 3 (AI Gateways)** with traffic metrics.
- **Audit Log**: Inspect the newly generated `POLICY_DECISION` block and verify cryptographic hash integrity.
