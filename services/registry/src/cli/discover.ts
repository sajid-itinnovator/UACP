// Narrative steps 1-2 (docs/DEMO_DEVELOPMENT_PLAN.md §6): cold start, then
// shadow yield. Run discovery across all three simulated platforms and
// print what the registry now looks like.
import { createBedrockAdapter } from "@uacp/adapter-bedrock";
import { createCopilotStudioAdapter } from "@uacp/adapter-copilot-studio";
import { createFoundryAdapter } from "@uacp/adapter-foundry";
import { createLitellmAdapter } from "@uacp/adapter-litellm";
import { closePool, getPool, loadEnv } from "@uacp/shared";
import { reconcileAdapter } from "../reconcile.js";

loadEnv();

async function main(): Promise<void> {
  const pool = getPool();
  const adapters = [createBedrockAdapter(), createFoundryAdapter(), createCopilotStudioAdapter(), createLitellmAdapter()];

  console.log("Running discovery across 4 platforms (3 simulated, 1 real)...\n");
  for (const adapter of adapters) {
    const summary = await reconcileAdapter(pool, adapter);
    console.log(`[${adapter.id}]`);
    console.log(`  discovered:            ${summary.discovered}`);
    console.log(`  new entries:           ${summary.newEntries}`);
    console.log(`  matched (rescanned):   ${summary.matchedEntries}`);
    console.log(`  pending links queued:  ${summary.pendingLinksQueued}`);
    console.log(`  MISSING findings:      ${summary.missingFindings}`);
    console.log(`  scanned scopes:        ${summary.scannedScopes.join(", ") || "(none)"}`);
    console.log(`  skipped scopes:        ${summary.skippedScopes.join(", ") || "(none)"}`);
    console.log();
  }

  const { rows: originRows } = await pool.query<{ origin: string; n: number }>(
    `SELECT origin, count(*)::int AS n FROM registry_entry GROUP BY origin ORDER BY origin`,
  );
  console.log("Estate by origin:");
  for (const row of originRows) {
    console.log(`  ${row.origin}: ${row.n}`);
  }

  const { rows: findingRows } = await pool.query<{ finding_type: string; n: number }>(
    `SELECT finding_type, count(*)::int AS n FROM finding WHERE state = 'OPEN'
     GROUP BY finding_type ORDER BY finding_type`,
  );
  console.log("\nOpen findings:");
  if (findingRows.length === 0) console.log("  (none)");
  for (const row of findingRows) {
    console.log(`  ${row.finding_type}: ${row.n}`);
  }

  await closePool();
}

main().catch((err: unknown) => {
  console.error(err);
  process.exitCode = 1;
});
