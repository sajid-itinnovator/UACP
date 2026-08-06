import type { Pool } from "pg";
import { uuidv7 } from "@uacp/shared";
import type { EntryKind, EntryOrigin, LifecycleState } from "@uacp/shared";
import { initialStateForOrigin } from "./lifecycle.js";

export interface RegistryEntryRow {
  entryId: string;
  kind: EntryKind;
  displayName: string;
  platform: string;
  platformRefHash: string;
  nativePrincipal: string;
  ownerPrincipal: string | null;
  businessOwner: string | null;
  riskTier: string | null;
  lifecycleState: LifecycleState;
  origin: EntryOrigin;
  dataClasses: string[];
  resourceRefs: string[];
  principalId: string | null;
  firstSeenAt: string;
  lastSeenAt: string;
  missCount: number;
  version: number;
}

interface RegistryEntryQueryRow {
  entry_id: string;
  kind: EntryKind;
  display_name: string;
  platform: string;
  platform_ref_hash: Buffer;
  native_principal: string;
  owner_principal: string | null;
  business_owner: string | null;
  risk_tier: string | null;
  lifecycle_state: LifecycleState;
  origin: EntryOrigin;
  data_classes: string[];
  resource_refs: string[];
  principal_id: string | null;
  first_seen_at: string;
  last_seen_at: string;
  miss_count: number;
  version: number;
}

function toRow(r: RegistryEntryQueryRow): RegistryEntryRow {
  return {
    entryId: r.entry_id,
    kind: r.kind,
    displayName: r.display_name,
    platform: r.platform,
    platformRefHash: r.platform_ref_hash.toString("hex"),
    nativePrincipal: r.native_principal,
    ownerPrincipal: r.owner_principal,
    businessOwner: r.business_owner,
    riskTier: r.risk_tier,
    lifecycleState: r.lifecycle_state,
    origin: r.origin,
    dataClasses: r.data_classes,
    resourceRefs: r.resource_refs,
    principalId: r.principal_id,
    firstSeenAt: r.first_seen_at,
    lastSeenAt: r.last_seen_at,
    missCount: r.miss_count,
    version: r.version,
  };
}

const SELECT_COLUMNS = `
  entry_id, kind, display_name, platform, platform_ref_hash, native_principal,
  owner_principal, business_owner, risk_tier, lifecycle_state, origin,
  data_classes, resource_refs, principal_id, first_seen_at, last_seen_at,
  miss_count, version
`;

export async function findByPlatformRefHash(
  pool: Pool,
  platform: string,
  platformRefHashHex: string,
): Promise<RegistryEntryRow | null> {
  const { rows } = await pool.query<RegistryEntryQueryRow>(
    `SELECT ${SELECT_COLUMNS} FROM registry_entry WHERE platform = $1 AND platform_ref_hash = $2::bytea`,
    [platform, Buffer.from(platformRefHashHex, "hex")],
  );
  return rows[0] ? toRow(rows[0]) : null;
}

export async function findByEntryId(pool: Pool, entryId: string): Promise<RegistryEntryRow | null> {
  const { rows } = await pool.query<RegistryEntryQueryRow>(
    `SELECT ${SELECT_COLUMNS} FROM registry_entry WHERE entry_id = $1`,
    [entryId],
  );
  return rows[0] ? toRow(rows[0]) : null;
}

export interface CreateEntryInput {
  kind: EntryKind;
  displayName: string;
  platform: string;
  platformRef: Record<string, unknown>;
  platformRefHashHex: string;
  nativePrincipal: string;
  dataClasses: string[];
  resourceRefs: string[];
  firstSeenAt: string;
  origin: EntryOrigin;
}

/** F1/F4: entries with no derivable owner are created anyway with a finding — never rejected. */
export async function createEntry(pool: Pool, input: CreateEntryInput): Promise<RegistryEntryRow> {
  const entryId = uuidv7();
  const lifecycleState = initialStateForOrigin(input.origin);
  const { rows } = await pool.query<RegistryEntryQueryRow>(
    `INSERT INTO registry_entry
       (entry_id, kind, display_name, platform, platform_ref, platform_ref_hash,
        native_principal, lifecycle_state, origin, data_classes, resource_refs,
        first_seen_at, last_seen_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$12)
     RETURNING ${SELECT_COLUMNS}`,
    [
      entryId,
      input.kind,
      input.displayName,
      input.platform,
      input.platformRef,
      Buffer.from(input.platformRefHashHex, "hex"),
      input.nativePrincipal,
      lifecycleState,
      input.origin,
      input.dataClasses,
      input.resourceRefs,
      input.firstSeenAt,
    ],
  );
  return toRow(rows[0]!);
}

/** Exact match on a rescan: bump last_seen_at and reconcile mutable fields, reset miss_count. */
export async function touchAndReconcile(
  pool: Pool,
  entryId: string,
  fields: { displayName: string; dataClasses: string[]; resourceRefs: string[] },
): Promise<void> {
  await pool.query(
    `UPDATE registry_entry
     SET last_seen_at = now(), display_name = $2, data_classes = $3,
         resource_refs = $4, miss_count = 0, version = version + 1
     WHERE entry_id = $1`,
    [entryId, fields.displayName, fields.dataClasses, fields.resourceRefs],
  );
}

/** ASSERTED path (LLD §5.2): the platform_ref changed but the uacp.entry_id tag proves it's the same entry. */
export async function rehome(
  pool: Pool,
  entryId: string,
  platform: string,
  platformRef: Record<string, unknown>,
  platformRefHashHex: string,
  nativePrincipal: string,
): Promise<void> {
  await pool.query(
    `UPDATE registry_entry
     SET platform_ref = $3, platform_ref_hash = $4::bytea, native_principal = $5,
         last_seen_at = now(), miss_count = 0, version = version + 1
     WHERE entry_id = $1 AND platform = $2`,
    [entryId, platform, platformRef, Buffer.from(platformRefHashHex, "hex"), nativePrincipal],
  );
}

export async function setOwnerIfUnset(pool: Pool, entryId: string, ownerPrincipal: string): Promise<void> {
  await pool.query(
    `UPDATE registry_entry SET owner_principal = $2, version = version + 1
     WHERE entry_id = $1 AND owner_principal IS NULL`,
    [entryId, ownerPrincipal],
  );
}

export async function setOwner(pool: Pool, entryId: string, ownerPrincipal: string): Promise<void> {
  await pool.query(
    `UPDATE registry_entry SET owner_principal = $2, version = version + 1 WHERE entry_id = $1`,
    [entryId, ownerPrincipal],
  );
}

export interface MatchCandidateRow {
  entryId: string;
  kind: EntryKind;
  platform: string;
  displayName: string;
  ownerHint: string | null;
  firstSeenAt: string;
  resourceRefs: string[];
}

/** Candidates for cross-platform identity correlation: same kind, a different platform, not decommissioned. */
export async function findMatchCandidates(
  pool: Pool,
  kind: EntryKind,
  excludePlatform: string,
): Promise<MatchCandidateRow[]> {
  const { rows } = await pool.query<{
    entry_id: string;
    kind: EntryKind;
    platform: string;
    display_name: string;
    owner_principal: string | null;
    first_seen_at: string;
    resource_refs: string[];
  }>(
    `SELECT entry_id, kind, platform, display_name, owner_principal, first_seen_at, resource_refs
     FROM registry_entry
     WHERE kind = $1 AND platform <> $2 AND lifecycle_state <> 'DECOMMISSIONED'`,
    [kind, excludePlatform],
  );
  return rows.map((r) => ({
    entryId: r.entry_id,
    kind: r.kind,
    platform: r.platform,
    displayName: r.display_name,
    ownerHint: r.owner_principal,
    firstSeenAt: r.first_seen_at,
    resourceRefs: r.resource_refs,
  }));
}

/** Entries the MISS pass considers: currently active/approved on this platform. */
export async function listActiveOnPlatform(pool: Pool, platform: string): Promise<RegistryEntryRow[]> {
  const { rows } = await pool.query<RegistryEntryQueryRow>(
    `SELECT ${SELECT_COLUMNS} FROM registry_entry
     WHERE platform = $1 AND lifecycle_state IN ('ACTIVE', 'APPROVED')`,
    [platform],
  );
  return rows.map(toRow);
}

export async function incrementMissCount(pool: Pool, entryId: string): Promise<number> {
  const { rows } = await pool.query<{ miss_count: number }>(
    `UPDATE registry_entry SET miss_count = miss_count + 1, version = version + 1
     WHERE entry_id = $1 RETURNING miss_count`,
    [entryId],
  );
  return rows[0]!.miss_count;
}

export async function recordBlindSpot(
  pool: Pool,
  platform: string,
  scannedScopes: string[],
  skippedScopes: string[],
): Promise<void> {
  await pool.query(
    `INSERT INTO blind_spot_report (platform, scanned_at, scanned_scopes, skipped_scopes)
     VALUES ($1, now(), $2, $3)`,
    [platform, scannedScopes, skippedScopes],
  );
}
