// Drives one real, end-to-end demo call: looks up the agent's registry
// entry, calls services/litellm-gateway (which checks delegation, calls the
// real LiteLLM proxy on ALLOW, and records evidence either way), and prints
// what happened. Run `npm run seed:litellm` once first so the agent exists
// in the registry and holds an active delegation.
//
// Usage: tsx scripts/run-litellm-agent.ts <agent-name> "<prompt>"
import { AGENT_PRINCIPALS } from "./litellm-agents.js";

const REGISTRY_URL = process.env.REGISTRY_URL ?? "http://localhost:3000";
const LITELLM_GATEWAY_URL = process.env.LITELLM_GATEWAY_URL ?? "http://localhost:3006";

interface RegistryEntry {
  entry_id: string;
  display_name: string;
  platform: string;
}

async function findEntryId(agentName: string): Promise<string> {
  const response = await fetch(`${REGISTRY_URL}/v1/entries`);
  if (!response.ok) throw new Error(`registry /v1/entries returned ${response.status}`);
  const { entries } = (await response.json()) as { entries: RegistryEntry[] };
  const match = entries.find((e) => e.display_name === agentName && e.platform === "litellm");
  if (!match) {
    throw new Error(`no registry entry for "${agentName}" on platform "litellm" — run \`npm run seed:litellm\` first`);
  }
  return match.entry_id;
}

async function main(): Promise<void> {
  const [agentName, ...promptParts] = process.argv.slice(2);
  const prompt = promptParts.join(" ");
  if (!agentName || !prompt) {
    console.error('Usage: tsx scripts/run-litellm-agent.ts <agent-name> "<prompt>"');
    console.error(`Known agents: ${Object.keys(AGENT_PRINCIPALS).join(", ")}`);
    process.exitCode = 1;
    return;
  }
  const identity = AGENT_PRINCIPALS[agentName];
  if (!identity) {
    console.error(`Unknown agent "${agentName}". Known agents: ${Object.keys(AGENT_PRINCIPALS).join(", ")}`);
    process.exitCode = 1;
    return;
  }

  const entryId = await findEntryId(agentName);
  console.log(`[${agentName}] entryId=${entryId} principalId=${identity.principalId}`);
  console.log(`[${agentName}] calling litellm-gateway (this can take a while on a CPU-bound local model)...`);

  const response = await fetch(`${LITELLM_GATEWAY_URL}/v1/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      entryId,
      principalId: identity.principalId,
      delegationId: identity.delegationId,
      agentName,
      messages: [{ role: "user", content: prompt }],
    }),
  });
  const data = (await response.json()) as {
    decision: string;
    executed: boolean;
    result?: string;
    reason?: string;
    error?: string;
    evidence: { hash: string; seq: string };
  };

  console.log(`[${agentName}] decision=${data.decision} executed=${data.executed}`);
  if (data.executed) {
    console.log(`[${agentName}] response: ${data.result}`);
  } else {
    console.log(`[${agentName}] not executed: ${data.reason ?? data.error}`);
  }
  console.log(`[${agentName}] evidence: seq=${data.evidence?.seq} hash=${data.evidence?.hash}`);
}

main().catch((err: unknown) => {
  console.error(err);
  process.exitCode = 1;
});
