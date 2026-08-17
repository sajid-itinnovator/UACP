// Drives one real, end-to-end demo call through services/model-gateway:
// looks up the gateway's registry entry, calls POST /v1/chat (which checks
// delegation, calls the real upstream model on ALLOW, records evidence
// either way), and prints what happened. Run
// `npm run seed:model-gateway` once first so the demo principal holds an
// active delegation.
//
// Usage: tsx scripts/run-model-gateway-agent.ts <gatewayId> "<prompt>"
import { DEMO_PRINCIPAL_ID, DEMO_DELEGATION_ID } from "./model-gateway-agents.js";

const REGISTRY_URL = process.env.REGISTRY_URL ?? "http://localhost:3010";
const MODEL_GATEWAY_URL = process.env.MODEL_GATEWAY_URL ?? "http://localhost:3017";

interface RegistryEntry {
  entry_id: string;
  display_name: string;
  platform: string;
}

async function findEntryId(gatewayId: string): Promise<string> {
  const response = await fetch(`${REGISTRY_URL}/v1/entries`);
  if (!response.ok) throw new Error(`registry /v1/entries returned ${response.status}`);
  const { entries } = (await response.json()) as { entries: RegistryEntry[] };
  const match = entries.find((e) => e.platform === gatewayId);
  if (!match) throw new Error(`no registry entry for platform "${gatewayId}" — is it configured in config/gateways.json?`);
  return match.entry_id;
}

async function main(): Promise<void> {
  const [gatewayId, ...promptParts] = process.argv.slice(2);
  const prompt = promptParts.join(" ");
  if (!gatewayId || !prompt) {
    console.error('Usage: tsx scripts/run-model-gateway-agent.ts <gatewayId> "<prompt>"');
    process.exitCode = 1;
    return;
  }

  const entryId = await findEntryId(gatewayId);
  console.log(`[${gatewayId}] entryId=${entryId} principalId=${DEMO_PRINCIPAL_ID}`);
  console.log(`[${gatewayId}] calling model-gateway...`);

  const response = await fetch(`${MODEL_GATEWAY_URL}/v1/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      gatewayId,
      entryId,
      principalId: DEMO_PRINCIPAL_ID,
      delegationId: DEMO_DELEGATION_ID,
      agentName: `${gatewayId}-demo-agent`,
      messages: [{ role: "user", content: prompt }],
    }),
  });
  const data = (await response.json()) as {
    decision: string;
    executed: boolean;
    result?: string;
    reason?: string;
    error?: string;
    traceId?: string;
    evidence: { hash: string; seq: string };
  };

  console.log(`[${gatewayId}] decision=${data.decision} executed=${data.executed}`);
  if (data.executed) {
    console.log(`[${gatewayId}] response: ${data.result}`);
  } else {
    console.log(`[${gatewayId}] not executed: ${data.reason ?? data.error}`);
  }
  console.log(`[${gatewayId}] traceId=${data.traceId} evidence: seq=${data.evidence?.seq} hash=${data.evidence?.hash}`);
}

main().catch((err: unknown) => {
  console.error(err);
  process.exitCode = 1;
});
