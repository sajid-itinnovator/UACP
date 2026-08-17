// Grants a demo delegation so services/model-gateway's hasActiveDelegation
// check ALLOWs calls made by scripts/run-model-gateway-agent.ts. Re-run any
// time — delegations are upserted by delegation_id.
import { closePool, getPool, loadEnv } from "@uacp/shared";
import { DEMO_PRINCIPAL_ID, DEMO_DELEGATION_ID } from "./model-gateway-agents.js";

loadEnv();

async function main(): Promise<void> {
  const pool = getPool();
  const grantedAt = new Date().toISOString();
  const notAfter = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(); // +1 year, demo-only

  await pool.query(
    `INSERT INTO delegation (delegation_id, human_principal, agent_principal_id, scope, granted_at, not_after, evidence_ref)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (delegation_id) DO UPDATE SET not_after = EXCLUDED.not_after`,
    [DEMO_DELEGATION_ID, "demo-operator@acme.example", DEMO_PRINCIPAL_ID, ["model-gateway:chat"], grantedAt, notAfter, "seed-model-gateway-agents"],
  );
  console.log(`[model-gateway] granted delegation ${DEMO_DELEGATION_ID} to principal ${DEMO_PRINCIPAL_ID}`);

  await closePool();
}

main().catch((err: unknown) => {
  console.error(err);
  process.exitCode = 1;
});
