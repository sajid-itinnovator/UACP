// Shared identities for the two LiteLLM demo agents — fixed UUIDs so
// scripts/seed-litellm-agents.ts (grants delegation) and
// scripts/run-litellm-agent.ts (spends it) always agree on who's calling,
// across repeated runs.
export const AGENT_PRINCIPALS: Record<string, { principalId: string; delegationId: string }> = {
  "chat-concierge-agent": {
    principalId: "9b1c7b3a-4b1a-4b8b-8f3a-1a2b3c4d5e01",
    delegationId: "9b1c7b3a-4b1a-4b8b-8f3a-1a2b3c4d5e11",
  },
  "ticket-triage-agent": {
    principalId: "9b1c7b3a-4b1a-4b8b-8f3a-1a2b3c4d5e02",
    delegationId: "9b1c7b3a-4b1a-4b8b-8f3a-1a2b3c4d5e12",
  },
};
