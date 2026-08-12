import { afterAll, beforeEach, describe, expect, it } from "vitest";
import pg from "pg";
import type { EventType } from "@uacp/shared";
import { appendEvidence, genesisHash, verifyChain } from "../src/chain.js";

// Requires a real Postgres with migrations applied (see db/migrations and
// `npm run migrate`) — the chain's correctness depends on Postgres's own
// transaction and locking behaviour, so it is deliberately not mocked
// (LLD §2.8: "an adapter that only passes against fixtures has not been
// tested" applies just as much to this).
//
// Deliberately NOT process.env.DATABASE_URL: this suite TRUNCATEs
// evidence_record and leaves deliberately-corrupted rows behind between
// runs. DATABASE_URL (from the repo-root .env) points at the live demo
// database — pointing this at it silently destroys demo data every test
// run. TEST_DATABASE_URL must be a separate database (see db/migrate.ts;
// `DATABASE_URL=postgres://.../uacp_test npm run migrate` sets one up).
const TEST_DATABASE_URL = process.env["TEST_DATABASE_URL"] ?? "postgres://uacp:uacp_dev@localhost:5432/uacp_test";
const pool = new pg.Pool({ connectionString: TEST_DATABASE_URL });

async function truncateEvidence(): Promise<void> {
  await pool.query("TRUNCATE evidence_record");
}

function baseInput(platform: string, n: string) {
  return {
    eventId: `01J9TEST${n}`,
    eventType: "POLICY_DECISION" as EventType,
    occurredAt: "2026-08-05T14:02:11.442Z",
    recordedAt: "2026-08-05T14:02:13.001Z",
    platform,
    body: { decision: "DENY", reasonCode: "TOOL_NOT_GRANTED", n },
  };
}

describe("evidence hash chain", () => {
  beforeEach(async () => {
    await truncateEvidence();
  });

  afterAll(async () => {
    await pool.end();
  });

  it("chains the first record to the platform genesis hash", async () => {
    const record = await appendEvidence(pool, baseInput("bedrock", "1"));

    expect(record.seq).toBe(1n);
    expect(record.prevHash).toBe(genesisHash("bedrock"));
    expect(record.hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it("chains each subsequent record to the previous record's hash", async () => {
    const first = await appendEvidence(pool, baseInput("bedrock", "1"));
    const second = await appendEvidence(pool, baseInput("bedrock", "2"));

    expect(second.seq).toBe(2n);
    expect(second.prevHash).toBe(first.hash);
  });

  it("keeps separate chains per platform", async () => {
    const bedrock = await appendEvidence(pool, baseInput("bedrock", "1"));
    const foundry = await appendEvidence(pool, baseInput("foundry", "1"));

    expect(bedrock.seq).toBe(1n);
    expect(foundry.seq).toBe(1n);
    expect(bedrock.prevHash).toBe(genesisHash("bedrock"));
    expect(foundry.prevHash).toBe(genesisHash("foundry"));
  });

  it("verifies a clean chain", async () => {
    await appendEvidence(pool, baseInput("bedrock", "1"));
    await appendEvidence(pool, baseInput("bedrock", "2"));
    await appendEvidence(pool, baseInput("bedrock", "3"));

    const result = await verifyChain(pool, "bedrock");
    expect(result.valid).toBe(true);
    expect(result.recordsChecked).toBe(3);
  });

  it("verifies an empty chain trivially", async () => {
    const result = await verifyChain(pool, "bedrock");
    expect(result.valid).toBe(true);
    expect(result.recordsChecked).toBe(0);
  });

  it("detects a tampered record body", async () => {
    await appendEvidence(pool, baseInput("bedrock", "1"));
    await appendEvidence(pool, baseInput("bedrock", "2"));

    await pool.query(
      "UPDATE evidence_record SET body = $1 WHERE platform = 'bedrock' AND seq = 1",
      [{ decision: "ALLOW", reasonCode: "TOOL_NOT_GRANTED", n: "1" }], // was DENY
    );

    const result = await verifyChain(pool, "bedrock");
    expect(result.valid).toBe(false);
    expect(result.brokenAtSeq).toBe(1n);
    expect(result.reason).toMatch(/hash mismatch/);
  });

  it("detects a deleted record as a chain gap", async () => {
    await appendEvidence(pool, baseInput("bedrock", "1"));
    await appendEvidence(pool, baseInput("bedrock", "2"));
    await appendEvidence(pool, baseInput("bedrock", "3"));

    await pool.query("DELETE FROM evidence_record WHERE platform = 'bedrock' AND seq = 2");

    const result = await verifyChain(pool, "bedrock");
    expect(result.valid).toBe(false);
    expect(result.brokenAtSeq).toBe(3n);
    expect(result.reason).toMatch(/gap in seq/);
  });

  it("rejects a rewritten prev_hash even if the row's own hash is recomputed to match", async () => {
    await appendEvidence(pool, baseInput("bedrock", "1"));
    await appendEvidence(pool, baseInput("bedrock", "2"));

    // Simulate an attacker rewriting history: point record 2 at a fake
    // prior hash. Its own hash no longer matches sha256(fake_prev + body).
    await pool.query(
      "UPDATE evidence_record SET prev_hash = $1 WHERE platform = 'bedrock' AND seq = 2",
      [Buffer.from("0".repeat(64), "hex")],
    );

    const result = await verifyChain(pool, "bedrock");
    expect(result.valid).toBe(false);
    expect(result.brokenAtSeq).toBe(2n);
  });
});
