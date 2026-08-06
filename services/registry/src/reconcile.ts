// Reconciliation — LLD §5.2 Listing 8, adapted with one deliberate
// deviation from the literal pseudocode, documented at the point it applies
// below. Everything else follows the algorithm and its branches as
// specified.
import type { Pool } from "pg";
import type { PlatformAdapter } from "@uacp/adapter-framework";
import { heuristicMatch, queuePendingLink, type MatchableEntry } from "@uacp/identity-correlation";
import { openFinding, resolveFindingsOfType } from "./findings.js";
import {
  createEntry,
  findByEntryId,
  findByPlatformRefHash,
  findMatchCandidates,
  incrementMissCount,
  listActiveOnPlatform,
  recordBlindSpot,
  rehome,
  setOwnerIfUnset,
  touchAndReconcile,
  type RegistryEntryRow,
} from "./repo.js";

const MISS_THRESHOLD = 3; // LLD §5.2 Listing 8 default

export interface ReconcileSummary {
  platform: string;
  discovered: number;
  newEntries: number;
  matchedEntries: number;
  pendingLinksQueued: number;
  missingFindings: number;
  scannedScopes: string[];
  skippedScopes: string[];
}

export async function reconcileAdapter(pool: Pool, adapter: PlatformAdapter): Promise<ReconcileSummary> {
  const { entries, scannedScopes, skippedScopes } = await adapter.discover();
  const seenEntryIds = new Set<string>();
  let newEntries = 0;
  let matchedEntries = 0;
  let pendingLinksQueued = 0;

  for (const obj of entries) {
    let entry: RegistryEntryRow | null = await findByPlatformRefHash(pool, adapter.id, obj.platformRefHash);

    if (entry) {
      await touchAndReconcile(pool, entry.entryId, {
        displayName: obj.displayName,
        dataClasses: obj.dataClasses ?? [],
        resourceRefs: obj.resourceRefs ?? [],
      });
      matchedEntries++;
    } else {
      const assertedEntryId = obj.tags?.["uacp.entry_id"];
      const assertedEntry = assertedEntryId ? await findByEntryId(pool, assertedEntryId) : null;

      if (assertedEntry && assertedEntry.platform === adapter.id) {
        // ASSERTED path: platform_ref changed (e.g. a redeploy) but our own
        // tag survived — same logical entry, update its reference.
        await rehome(pool, assertedEntry.entryId, adapter.id, obj.platformRef, obj.platformRefHash, obj.nativePrincipal);
        entry = { ...assertedEntry, platformRefHash: obj.platformRefHash, nativePrincipal: obj.nativePrincipal };
        matchedEntries++;
      } else {
        entry = await createEntry(pool, {
          kind: obj.kind,
          displayName: obj.displayName,
          platform: adapter.id,
          platformRef: obj.platformRef,
          platformRefHashHex: obj.platformRefHash,
          nativePrincipal: obj.nativePrincipal,
          dataClasses: obj.dataClasses ?? [],
          resourceRefs: obj.resourceRefs ?? [],
          firstSeenAt: obj.firstSeenAt,
          origin: "DISCOVERED",
        });
        newEntries++;
        await openFinding(pool, entry.entryId, "UNAPPROVED", "LOW");

        // Deviation from the literal Listing 8 pseudocode, and the plan's
        // §3 note on it: the source pseudocode's 0.5-0.8 confidence band
        // creates no registry entry at all ("no entry created yet"). That
        // would make a real, distinct thing on this platform invisible
        // just because a *correlation guess about it* is uncertain — which
        // contradicts "discovery over submission" (HLD §5). So this always
        // creates the entry (above); only the correlation *suggestion*
        // — not the entry's existence — waits on a human, for both the
        // 0.5-0.8 and 0.8+ bands alike (LLD §6.1's own table treats both
        // as "No — queued" anyway; they only differ in the confidence
        // recorded once confirmed).
        const candidateRows = await findMatchCandidates(pool, obj.kind, adapter.id);
        const candidates: MatchableEntry[] = candidateRows.map((c) => ({
          entryId: c.entryId,
          kind: c.kind,
          platform: c.platform,
          displayName: c.displayName,
          ownerHint: c.ownerHint,
          firstSeenAt: c.firstSeenAt,
          resourceRefs: c.resourceRefs,
        }));
        const matchTarget: MatchableEntry = {
          entryId: entry.entryId,
          kind: obj.kind,
          platform: adapter.id,
          displayName: obj.displayName,
          ownerHint: obj.ownerHint ?? null,
          firstSeenAt: obj.firstSeenAt,
          resourceRefs: obj.resourceRefs ?? [],
        };
        const { score, candidate, signals } = heuristicMatch(matchTarget, candidates);

        if (candidate && signals && score >= 0.5) {
          await queuePendingLink(pool, {
            newEntryId: entry.entryId,
            candidateEntryId: candidate.entryId,
            score,
            signals,
          });
          pendingLinksQueued++;
        }
      }
    }

    if (obj.ownerHint && !entry.ownerPrincipal) {
      await setOwnerIfUnset(pool, entry.entryId, obj.ownerHint);
      entry = { ...entry, ownerPrincipal: obj.ownerHint };
    }
    if (!entry.ownerPrincipal) {
      await openFinding(pool, entry.entryId, "UNOWNED", "MEDIUM");
    } else {
      await resolveFindingsOfType(pool, entry.entryId, "UNOWNED");
    }

    if (typeof adapter.writeBack === "function" && !obj.tags?.["uacp.entry_id"]) {
      await adapter.writeBack(obj.platformRef, entry.entryId);
    }

    seenEntryIds.add(entry.entryId);
  }

  // Only scopes actually scanned may produce MISSING findings (LLD §5.2:
  // "without it, a credential losing access to a scope would mark every
  // entry in it as deleted"). Demo simplification: registry_entry has no
  // per-scope association, so this treats "any scope scanned" as "the
  // whole platform was in scope this cycle" rather than reasoning about
  // individual scopes.
  let missingFindings = 0;
  if (scannedScopes.length > 0) {
    const activeEntries = await listActiveOnPlatform(pool, adapter.id);
    for (const candidate of activeEntries) {
      if (seenEntryIds.has(candidate.entryId)) continue;
      const missCount = await incrementMissCount(pool, candidate.entryId);
      if (missCount >= MISS_THRESHOLD) {
        await openFinding(pool, candidate.entryId, "MISSING", "MEDIUM");
        missingFindings++;
      }
    }
  }

  await recordBlindSpot(pool, adapter.id, scannedScopes, skippedScopes);

  return {
    platform: adapter.id,
    discovered: entries.length,
    newEntries,
    matchedEntries,
    pendingLinksQueued,
    missingFindings,
    scannedScopes,
    skippedScopes,
  };
}
