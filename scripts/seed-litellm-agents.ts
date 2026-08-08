// One-time demo setup: discover the litellm platform's fixture agents into
// the registry (same reconcileAdapter path `registry discover` uses for the
// other 3 platforms), then grant each demo agent a delegation so
// services/litellm-gateway's hasActiveDelegation check ALLOWs their calls.
// Re-run any time — discovery is idempotent and delegations are upserted by
// agent_principal_id.
import { createLitellmAdapter } from "@uacp/adapter-litellm";
import { closePool, getPool, loadEnv } from "@uacp/shared";
import { reconcileAdapter } from "../services/registry/src/reconcile.js";
import { AGENT_PRINCIPALS } from "./litellm-agents.js";

loadEnv();

async function main(): Promise<void> {
  const pool = getPool();

  const summary = await reconcileAdapter(pool, createLitellmAdapter());
  console.log(`[litellm] discovered=${summary.discovered} new=${summary.newEntries} matched=${summary.matchedEntries}`);

  const grantedAt = new Date().toISOString();
  const notAfter = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(); // +1 year, demo-only

  for (const [agentName, { principalId, delegationId }] of Object.entries(AGENT_PRINCIPALS)) {
    await pool.query(
      `INSERT INTO delegation (delegation_id, human_principal, agent_principal_id, scope, granted_at, not_after, evidence_ref)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (delegation_id) DO UPDATE SET not_after = EXCLUDED.not_after`,
      [delegationId, "demo-operator@acme.example", principalId, ["litellm:chat"], grantedAt, notAfter, `seed-litellm-agents:${agentName}`],
    );
    console.log(`[litellm] ${agentName}: principalId=${principalId} delegationId=${delegationId}`);
  }

  await closePool();
}

main().catch((err: unknown) => {
  console.error(err);
  process.exitCode = 1;
});
