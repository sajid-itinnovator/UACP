// Narrative step 4: show the queued heuristic identity match and confirm
// it — heuristic links are never auto-applied (F8), a human always does
// this step.
import { closePool, getPool, loadEnv } from "@uacp/shared";
import { confirmPendingLink, listPendingLinks, rejectPendingLink } from "@uacp/identity-correlation";

loadEnv();

async function main(): Promise<void> {
  const [command, ...rest] = process.argv.slice(2);
  const pool = getPool();

  if (command === undefined || command === "list") {
    const pending = await listPendingLinks(pool);
    if (pending.length === 0) {
      console.log("No pending identity-correlation links.");
    }
    for (const p of pending) {
      console.log(p.pendingLinkId);
      console.log(`  ${p.newDisplayName} (${p.newPlatform})  <->  ${p.candidateDisplayName} (${p.candidatePlatform})`);
      console.log(`  score: ${p.score.toFixed(3)}`);
      console.log(`  signals: ${JSON.stringify(p.signals)}`);
      console.log();
    }
  } else if (command === "confirm") {
    const [id, confirmedBy] = rest;
    if (!id || !confirmedBy) {
      console.error("usage: npm run pending-links -- confirm <pendingLinkId> <confirmedBy>");
      process.exitCode = 1;
    } else {
      const result = await confirmPendingLink(pool, id, confirmedBy);
      console.log(`Confirmed. principal_id = ${result.principalId}`);
      for (const e of result.entries) {
        console.log(`  ${e.platform}: ${e.nativePrincipal} (entry ${e.entryId})`);
      }
    }
  } else if (command === "reject") {
    const [id, resolvedBy] = rest;
    if (!id || !resolvedBy) {
      console.error("usage: npm run pending-links -- reject <pendingLinkId> <resolvedBy>");
      process.exitCode = 1;
    } else {
      await rejectPendingLink(pool, id, resolvedBy);
      console.log(`Rejected ${id}.`);
    }
  } else {
    console.error("usage: npm run pending-links -- [list | confirm <id> <by> | reject <id> <by>]");
    process.exitCode = 1;
  }

  await closePool();
}

main().catch((err: unknown) => {
  console.error(err);
  process.exitCode = 1;
});
