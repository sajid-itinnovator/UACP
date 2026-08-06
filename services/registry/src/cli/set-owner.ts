// Narrative step 3: assign an owner to a discovered entry and watch its
// UNOWNED finding clear.
import { closePool, getPool, loadEnv } from "@uacp/shared";
import { resolveFindingsOfType } from "../findings.js";
import { findByEntryId, setOwner } from "../repo.js";

loadEnv();

async function main(): Promise<void> {
  const [entryId, owner] = process.argv.slice(2);
  if (!entryId || !owner) {
    console.error("usage: npm run set-owner -- <entryId> <ownerEmail>");
    process.exitCode = 1;
    return;
  }

  const pool = getPool();
  const entry = await findByEntryId(pool, entryId);
  if (!entry) {
    console.error(`no entry found with id ${entryId}`);
    process.exitCode = 1;
    await closePool();
    return;
  }

  await setOwner(pool, entryId, owner);
  await resolveFindingsOfType(pool, entryId, "UNOWNED");
  console.log(`${entry.displayName} (${entry.platform}) owner set to ${owner}`);
  await closePool();
}

main().catch((err: unknown) => {
  console.error(err);
  process.exitCode = 1;
});
