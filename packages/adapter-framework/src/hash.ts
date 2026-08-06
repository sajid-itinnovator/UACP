import { createHash } from "node:crypto";

/**
 * platform_ref_hash — "the only thing standing between 'we discovered 40
 * agents' and 'we discovered the same 40 agents four times'" (LLD §2.1).
 * Callers must derive `stableId` from the platform's most immutable
 * identifier (never a display name, never anything a rename could touch) —
 * that choice lives in each adapter, not here. This just fixes the hashing
 * so every adapter does it the same way.
 */
export function hashPlatformRef(stableId: string): string {
  return createHash("sha256").update(stableId, "utf8").digest("hex");
}
