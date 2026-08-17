// Shared identity for the model-gateway demo agents — a fixed principal so
// scripts/seed-model-gateway-agents.ts (grants delegation) and
// scripts/run-model-gateway-agent.ts (spends it) always agree on who's
// calling, across repeated runs.
export const DEMO_PRINCIPAL_ID = "9b1c7b3a-4b1a-4b8b-8f3a-1a2b3c4d5e03";
export const DEMO_DELEGATION_ID = "9b1c7b3a-4b1a-4b8b-8f3a-1a2b3c4d5e13";
