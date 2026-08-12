import { afterAll, beforeEach, describe, expect, it } from "vitest";
import pg from "pg";
import { createBedrockAdapter } from "@uacp/adapter-bedrock";
import { createFoundryAdapter } from "@uacp/adapter-foundry";
import type { DiscoveryResult, PlatformAdapter } from "@uacp/adapter-framework";
import { confirmPendingLink, listPendingLinks } from "@uacp/identity-correlation";
import { reconcileAdapter } from "../src/reconcile.js";
import { listOpenFindings } from "../src/findings.js";

// Deliberately NOT process.env.DATABASE_URL — this suite TRUNCATEs
// registry_entry and friends before every test. DATABASE_URL (from the
// repo-root .env) points at the live demo database; running this suite
// against it destroys real registry data on every run. See the matching
// note in packages/evidence/test/chain.test.ts.
const TEST_DATABASE_URL = process.env["TEST_DATABASE_URL"] ?? "postgres://uacp:uacp_dev@localhost:5432/uacp_test";
const pool = new pg.Pool({ connectionString: TEST_DATABASE_URL });

async function resetDb(): Promise<void> {
  await pool.query(
    "TRUNCATE finding, pending_link, principal_link, blind_spot_report, entry_version, registry_entry RESTART IDENTITY CASCADE",
  );
}

/** A minimal, fully controllable adapter double for the MISSING-finding test. */
function fakeAdapter(id: string, discoverResults: DiscoveryResult[]): PlatformAdapter {
  let call = 0;
  return {
    id,
    schemaVersion: 1,
    async capabilities() {
      return {};
    },
    async discover() {
      const result = discoverResults[Math.min(call, discoverResults.length - 1)]!;
      call++;
      return result;
    },
    async compile() {
      return { artifact: null, lossReport: [] };
    },
    async push() {
      return { status: "APPLIED" as const };
    },
    async attest() {
      return { inSync: true, drift: [], unattestableControls: [] };
    },
    async collect() {
      return [];
    },
  };
}

describe("reconcileAdapter", () => {
  beforeEach(async () => {
    await resetDb();
  });

  afterAll(async () => {
    await pool.end();
  });

  it("creates a new DISCOVERED entry for every fixture entry on a cold start", async () => {
    const summary = await reconcileAdapter(pool, createBedrockAdapter());

    expect(summary.discovered).toBe(14);
    expect(summary.newEntries).toBe(14);
    expect(summary.matchedEntries).toBe(0);

    const { rows } = await pool.query("SELECT origin, lifecycle_state FROM registry_entry");
    expect(rows).toHaveLength(14);
    for (const row of rows) {
      expect(row.origin).toBe("DISCOVERED");
      expect(row.lifecycle_state).toBe("ACTIVE"); // discovered entries start ACTIVE, not PROPOSED
    }
  });

  it("opens UNOWNED findings for entries with no owner hint, and only those", async () => {
    await reconcileAdapter(pool, createBedrockAdapter());
    const findings = await listOpenFindings(pool);
    const unowned = findings.filter((f) => f.findingType === "UNOWNED");

    // sandbox-echo-bot, claude-sonnet-5-bedrock, onboarding-helper, ticket-creator
    expect(unowned).toHaveLength(4);
  });

  it("opens an UNAPPROVED finding for every newly discovered entry", async () => {
    await reconcileAdapter(pool, createBedrockAdapter());
    const findings = await listOpenFindings(pool);
    expect(findings.filter((f) => f.findingType === "UNAPPROVED")).toHaveLength(14);
  });

  it("is idempotent: rescanning an unchanged platform creates zero new entries (C1)", async () => {
    const adapter = createBedrockAdapter();
    const first = await reconcileAdapter(pool, adapter);
    const second = await reconcileAdapter(pool, adapter);

    expect(first.newEntries).toBe(14);
    expect(second.newEntries).toBe(0);
    expect(second.matchedEntries).toBe(14);

    const { rows } = await pool.query("SELECT count(*)::int AS n FROM registry_entry");
    expect(rows[0].n).toBe(14);
  });

  it("does not duplicate UNOWNED/UNAPPROVED findings across rescans", async () => {
    const adapter = createBedrockAdapter();
    await reconcileAdapter(pool, adapter);
    await reconcileAdapter(pool, adapter);

    const findings = await listOpenFindings(pool);
    expect(findings.filter((f) => f.findingType === "UNOWNED")).toHaveLength(4);
    expect(findings.filter((f) => f.findingType === "UNAPPROVED")).toHaveLength(14);
  });

  it("queues a pending identity-correlation link across platforms, and confirming it assigns a shared principal_id", async () => {
    await reconcileAdapter(pool, createBedrockAdapter());
    const foundrySummary = await reconcileAdapter(pool, createFoundryAdapter());

    expect(foundrySummary.pendingLinksQueued).toBeGreaterThanOrEqual(1);

    const pending = await listPendingLinks(pool);
    const claimsLink = pending.find(
      (p) => p.newDisplayName === "Claims Triage Assistant" && p.candidateDisplayName === "claims-triage-agent",
    );
    expect(claimsLink).toBeDefined();
    expect(claimsLink!.score).toBeGreaterThanOrEqual(0.5);

    const result = await confirmPendingLink(pool, claimsLink!.pendingLinkId, "governance-analyst@acme.example");
    expect(result.entries).toHaveLength(2);
    expect(result.entries[0]!.platform).not.toBe(result.entries[1]!.platform);

    const { rows } = await pool.query(
      "SELECT DISTINCT principal_id FROM registry_entry WHERE entry_id = ANY($1::uuid[])",
      [[result.entries[0]!.entryId, result.entries[1]!.entryId]],
    );
    expect(rows).toHaveLength(1); // both entries now share exactly one principal_id
    expect(rows[0].principal_id).toBe(result.principalId);

    const { rows: linkRows } = await pool.query(
      "SELECT platform, method, confidence FROM principal_link WHERE principal_id = $1 ORDER BY platform",
      [result.principalId],
    );
    expect(linkRows).toHaveLength(2);
    for (const link of linkRows) {
      expect(link.method).toBe("HEURISTIC");
      expect(Number(link.confidence)).toBeGreaterThanOrEqual(0.5);
      expect(Number(link.confidence)).toBeLessThanOrEqual(0.94);
    }
  });

  it("records a blind-spot report every scan, including skipped scopes", async () => {
    await reconcileAdapter(pool, createBedrockAdapter());
    const { rows } = await pool.query(
      "SELECT scanned_scopes, skipped_scopes FROM blind_spot_report WHERE platform = 'bedrock'",
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].scanned_scopes.length).toBeGreaterThan(0);
    expect(rows[0].skipped_scopes).toEqual([]);
  });

  it("raises MISSING after MISS_THRESHOLD consecutive scans without seeing a previously-active entry", async () => {
    const entryA = {
      kind: "AGENT" as const,
      displayName: "will-disappear",
      platformRef: { id: "a" },
      platformRefHash: "a".repeat(64),
      nativePrincipal: "a",
      ownerHint: "alice@acme.example",
      dataClasses: [],
      resourceRefs: [],
      tags: {},
      firstSeenAt: "2026-01-01T00:00:00.000Z",
      lastSeenAt: "2026-01-01T00:00:00.000Z",
    };
    const present: DiscoveryResult = { entries: [entryA], scannedScopes: ["all"], skippedScopes: [] };
    const absent: DiscoveryResult = { entries: [], scannedScopes: ["all"], skippedScopes: [] };

    const adapter = fakeAdapter("fake-platform", [present, absent, absent, absent]);

    await reconcileAdapter(pool, adapter); // scan 1: entry created, seen
    await reconcileAdapter(pool, adapter); // scan 2: miss 1
    await reconcileAdapter(pool, adapter); // scan 3: miss 2
    const scan4 = await reconcileAdapter(pool, adapter); // scan 4: miss 3 -> MISSING (threshold)

    expect(scan4.missingFindings).toBe(1);
    const findings = await listOpenFindings(pool);
    expect(findings.some((f) => f.findingType === "MISSING")).toBe(true);
  });

  it("never raises MISSING for a scope that was not scanned this cycle", async () => {
    const entryA = {
      kind: "AGENT" as const,
      displayName: "unscanned-scope-entry",
      platformRef: { id: "b" },
      platformRefHash: "b".repeat(64),
      nativePrincipal: "b",
      ownerHint: "alice@acme.example",
      dataClasses: [],
      resourceRefs: [],
      tags: {},
      firstSeenAt: "2026-01-01T00:00:00.000Z",
      lastSeenAt: "2026-01-01T00:00:00.000Z",
    };
    const present: DiscoveryResult = { entries: [entryA], scannedScopes: ["all"], skippedScopes: [] };
    const nothingScanned: DiscoveryResult = { entries: [], scannedScopes: [], skippedScopes: ["all"] };

    const adapter = fakeAdapter("fake-platform-2", [present, nothingScanned, nothingScanned, nothingScanned]);

    for (let i = 0; i < 4; i++) {
      await reconcileAdapter(pool, adapter);
    }

    const findings = await listOpenFindings(pool);
    expect(findings.some((f) => f.findingType === "MISSING")).toBe(false);
  });
});
