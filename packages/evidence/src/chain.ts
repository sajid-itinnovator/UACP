// Evidence hash chain — LLD §7.1 Listing 11, ported to TypeScript.
//
// hash = sha256(prev_hash + canonical_json(record_without_hash))
// Each platform partition starts from a genesis hash = sha256(platform),
// exactly as HLD §8.3 describes ("each partition starts with
// prev_hash = sha256(partition_key), so a partition cannot be substituted
// for another"). Demo simplification: the target design partitions by
// platform *and* day; the demo partitions by platform only (see the note in
// db/migrations/0003_evidence.sql), so genesis is per-platform here rather
// than per-platform-per-day.
import { createHash } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import type { EventType } from "@uacp/shared";
import { canonicalJson } from "./canonicalJson.js";

export interface EvidenceRecordInput {
  eventId: string;
  eventType: EventType;
  occurredAt: string;
  recordedAt: string;
  platform: string;
  entryId?: string | null;
  principalId?: string | null;
  delegationId?: string | null;
  decisionId?: string | null;
  traceId?: string | null;
  body: Record<string, unknown>;
  linkConfidence?: number;
}

export interface EvidenceRecordStored extends EvidenceRecordInput {
  seq: bigint;
  prevHash: string; // hex
  hash: string; // hex
}

function sha256Hex(input: string): string {
  return createHash("sha256").update(input, "utf8").digest("hex");
}

// A bytea column read back through a real pg.Pool arrives as a Buffer. Read
// back through the pglite HTTP bridge (packages/shared/src/dbServer.ts), it
// crosses a JSON.stringify/parse boundary first — Buffer's JSON form is
// {type:"Buffer",data:[...]}, which JSON.parse does NOT revive into a real
// Buffer, so a raw `.toString("hex")` on it silently returns
// "[object Object]" instead of the hash. Handle both shapes so the chain
// works the same regardless of which pool implementation is behind getPool().
function hashBufferToHex(value: unknown): string {
  if (Buffer.isBuffer(value)) return value.toString("hex");
  if (value instanceof Uint8Array) return Buffer.from(value).toString("hex");
  if (
    value && typeof value === "object" &&
    (value as { type?: unknown }).type === "Buffer" &&
    Array.isArray((value as { data?: unknown }).data)
  ) {
    return Buffer.from((value as { data: number[] }).data).toString("hex");
  }
  throw new Error(`Unexpected bytea value shape from pool: ${JSON.stringify(value)}`);
}

/** Genesis hash for a platform partition with no records yet. */
export function genesisHash(platform: string): string {
  return sha256Hex(platform);
}

// Postgres's own text rendering of a timestamptz ("2026-08-05 14:02:11.442+00")
// does not match the ISO 8601 string callers pass in ("2026-08-05T14:02:11.442Z"),
// so hashing the raw value would make a record read back from the database
// unverifiable even when nothing tampered with it. Route both the append-time
// input and the verify-time row through the same canonical form instead of
// relying on either side's serialization matching the other's byte-for-byte.
// Millisecond precision round-trips exactly because neither side ever writes
// finer-grained precision than that.
function toIso(value: string | Date): string {
  return (value instanceof Date ? value : new Date(value)).toISOString();
}

function computeHash(
  input: EvidenceRecordInput,
  seq: bigint,
  prevHash: string,
): string {
  const canonicalBody = canonicalJson({
    eventId: input.eventId,
    eventType: input.eventType,
    occurredAt: toIso(input.occurredAt),
    recordedAt: toIso(input.recordedAt),
    platform: input.platform,
    entryId: input.entryId ?? null,
    principalId: input.principalId ?? null,
    delegationId: input.delegationId ?? null,
    decisionId: input.decisionId ?? null,
    traceId: input.traceId ?? null,
    body: input.body,
    linkConfidence: input.linkConfidence ?? 1.0,
    seq: seq.toString(),
    prevHash,
  });
  return sha256Hex(prevHash + canonicalBody);
}

interface HeadRow {
  seq: string; // bigint comes back as string from pg by default
  hash: unknown; // Buffer via pg.Pool; {type:"Buffer",data:[...]} via the HTTP pool — see hashBufferToHex
}

/**
 * Append one evidence record to a platform's chain. Serialises per platform
 * via a transaction-scoped advisory lock (LLD §2.5 — "Evidence append is
 * strictly serialised per partition ... because the hash chain requires a
 * total order").
 */
export async function appendEvidence(
  pool: Pool,
  input: EvidenceRecordInput,
): Promise<EvidenceRecordStored> {
  const client: PoolClient = await pool.connect();
  try {
    await client.query("BEGIN");
    // hashtext() collapses the platform string to a 32-bit lock key; a
    // real deployment would key on (platform, day) once day partitioning
    // lands, per the note in 0003_evidence.sql.
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [input.platform]);

    const { rows } = await client.query<HeadRow>(
      `SELECT seq, hash FROM evidence_record
       WHERE platform = $1
       ORDER BY seq DESC
       LIMIT 1`,
      [input.platform],
    );

    const head = rows[0];
    const prevHash = head ? hashBufferToHex(head.hash) : genesisHash(input.platform);
    const seq = head ? BigInt(head.seq) + 1n : 1n;
    const hash = computeHash(input, seq, prevHash);

    await client.query(
      `INSERT INTO evidence_record
         (event_id, event_type, occurred_at, recorded_at, platform,
          entry_id, principal_id, delegation_id, decision_id, trace_id,
          body, link_confidence, seq, prev_hash, hash)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
      [
        input.eventId,
        input.eventType,
        input.occurredAt,
        input.recordedAt,
        input.platform,
        input.entryId ?? null,
        input.principalId ?? null,
        input.delegationId ?? null,
        input.decisionId ?? null,
        input.traceId ?? null,
        input.body,
        input.linkConfidence ?? 1.0,
        seq.toString(),
        "\\x" + prevHash,
        "\\x" + hash,
      ],
    );

    await client.query("COMMIT");
    return { ...input, seq, prevHash, hash };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export interface ChainVerificationResult {
  valid: boolean;
  recordsChecked: number;
  brokenAtSeq?: bigint;
  reason?: string;
}

interface EvidenceRow {
  event_id: string;
  event_type: EventType;
  occurred_at: Date;
  recorded_at: Date;
  platform: string;
  entry_id: string | null;
  principal_id: string | null;
  delegation_id: string | null;
  decision_id: string | null;
  trace_id: string | null;
  body: Record<string, unknown>;
  link_confidence: string;
  seq: string;
  prev_hash: unknown; // see hashBufferToHex
  hash: unknown; // see hashBufferToHex
}

/**
 * Walk a platform's chain in seq order, recomputing every hash and checking
 * for gaps. A chain that has never been verified is a chain nobody should
 * trust (HLD §8.3) — this is that verification job, at demo scale (a full
 * walk, not the daily random sample the real system would use).
 */
export async function verifyChain(pool: Pool, platform: string): Promise<ChainVerificationResult> {
  const { rows } = await pool.query<EvidenceRow>(
    `SELECT event_id, event_type, occurred_at, recorded_at, platform,
            entry_id, principal_id, delegation_id, decision_id, trace_id,
            body, link_confidence, seq, prev_hash, hash
     FROM evidence_record
     WHERE platform = $1
     ORDER BY seq ASC`,
    [platform],
  );

  let expectedPrevHash = genesisHash(platform);
  let expectedSeq = 1n;

  for (const row of rows) {
    const seq = BigInt(row.seq);
    if (seq !== expectedSeq) {
      return {
        valid: false,
        recordsChecked: rows.length,
        brokenAtSeq: seq,
        reason: `gap in seq: expected ${expectedSeq}, found ${seq}`,
      };
    }

    const input: EvidenceRecordInput = {
      eventId: row.event_id,
      eventType: row.event_type,
      occurredAt: toIso(row.occurred_at),
      recordedAt: toIso(row.recorded_at),
      platform: row.platform,
      entryId: row.entry_id,
      principalId: row.principal_id,
      delegationId: row.delegation_id,
      decisionId: row.decision_id,
      traceId: row.trace_id,
      body: row.body,
      linkConfidence: Number(row.link_confidence),
    };

    const storedPrevHash = hashBufferToHex(row.prev_hash);
    if (storedPrevHash !== expectedPrevHash) {
      return {
        valid: false,
        recordsChecked: rows.length,
        brokenAtSeq: seq,
        reason: `prev_hash mismatch at seq ${seq}`,
      };
    }

    const recomputedHash = computeHash(input, seq, storedPrevHash);
    const storedHash = hashBufferToHex(row.hash);
    if (recomputedHash !== storedHash) {
      return {
        valid: false,
        recordsChecked: rows.length,
        brokenAtSeq: seq,
        reason: `hash mismatch at seq ${seq} — record was tampered with or corrupted`,
      };
    }

    expectedPrevHash = storedHash;
    expectedSeq += 1n;
  }

  return { valid: true, recordsChecked: rows.length };
}
