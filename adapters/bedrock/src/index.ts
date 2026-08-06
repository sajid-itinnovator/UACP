// Simulated Bedrock/AgentCore adapter. Stands in for real discovery until
// admin credentials for a Bedrock tenant exist (PRD §9 — the dominant
// schedule risk this demo exists to route around). Reads a fixture instead
// of the AgentCore + Bedrock control-plane APIs, but implements the same
// PlatformAdapter contract real adapters will (LLD §4.1).
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { hashPlatformRef } from "@uacp/adapter-framework";
import type {
  AttestResult,
  Capability,
  CollectedEvent,
  CompileResult,
  ControlId,
  DiscoveredEntry,
  DiscoveryResult,
  PlatformAdapter,
  PolicyBundleInput,
  PushResult,
} from "@uacp/adapter-framework";

const __dirname = dirname(fileURLToPath(import.meta.url));

interface FixtureEntry {
  kind: DiscoveredEntry["kind"];
  displayName: string;
  stableId: string;
  ownerHint: string | null;
  dataClasses: string[];
  resourceRefs: string[];
  firstSeenAt: string;
}

function loadFixtures(): FixtureEntry[] {
  const path = join(__dirname, "..", "fixtures", "entries.json");
  return JSON.parse(readFileSync(path, "utf8")) as FixtureEntry[];
}

// LLD §4.6: "AgentCore Gateway evaluates policy before a tool call executes,
// and Guardrails verdicts feed that policy. Enforcement already sits outside
// agent code." This is the platform Sprint 1-3's one enforced control
// (tool-call authorization) targets.
const CAPABILITIES: Record<ControlId, Capability> = {
  "UACP-REG-02": {
    rung: "NATIVE",
    note: "AgentCore + Bedrock control-plane APIs enumerate agents, tools, MCP servers and resource tags.",
    verifiedAt: "2026-08-01T00:00:00.000Z",
  },
  "UACP-PG-03": {
    rung: "NATIVE",
    note: "AgentCore Gateway evaluates policy before a tool call executes, outside agent code.",
    verifiedAt: "2026-08-01T00:00:00.000Z",
  },
  "UACP-AUD-01": {
    rung: "NATIVE",
    note: "CloudTrail plus Bedrock model invocation logging (verify it's enabled — defaults off) and AgentCore observability.",
    verifiedAt: "2026-08-01T00:00:00.000Z",
  },
};

/**
 * Factory rather than a singleton: each instance holds its own in-memory
 * copy of the fixture so `writeBack` can mutate simulated platform state
 * (the uacp.entry_id tag) without touching the fixture file on disk, and
 * so tests get a clean, isolated adapter per run.
 */
export function createBedrockAdapter(): PlatformAdapter {
  const live: FixtureEntry[] = structuredClone(loadFixtures());
  const writtenBackTags = new Map<string, string>(); // stableId -> entryId

  function toDiscoveredEntry(f: FixtureEntry): DiscoveredEntry {
    const tags: Record<string, string> = {};
    const written = writtenBackTags.get(f.stableId);
    if (written !== undefined) {
      tags["uacp.entry_id"] = written;
    }
    return {
      kind: f.kind,
      displayName: f.displayName,
      platformRef: { arn: f.stableId, region: "us-east-1" },
      platformRefHash: hashPlatformRef(f.stableId), // ARN — immutable, unlike displayName
      nativePrincipal: f.stableId,
      ownerHint: f.ownerHint,
      dataClasses: f.dataClasses,
      resourceRefs: f.resourceRefs,
      tags,
      firstSeenAt: f.firstSeenAt,
      lastSeenAt: new Date().toISOString(),
    };
  }

  return {
    id: "bedrock",
    schemaVersion: 1,

    async capabilities() {
      return CAPABILITIES;
    },

    async discover(): Promise<DiscoveryResult> {
      return {
        entries: live.map(toDiscoveredEntry),
        scannedScopes: ["account:123456789012:region:us-east-1"],
        skippedScopes: [],
      };
    },

    // Sprint 2 (Policy Service) replaces these four with real Cedar
    // compilation, a live push to AgentCore Policy, and real attestation.
    // Trivial-but-honest stubs for now — not a claim that policy
    // distribution works yet.
    async compile(bundle: PolicyBundleInput): Promise<CompileResult> {
      return { artifact: { platform: "bedrock", bundleVersion: bundle.version }, lossReport: [] };
    },

    async push(): Promise<PushResult> {
      return { status: "APPLIED" };
    },

    async attest(): Promise<AttestResult> {
      return { inSync: true, drift: [], unattestableControls: [] };
    },

    async collect(): Promise<CollectedEvent[]> {
      return [];
    },

    async writeBack(platformRef, entryId): Promise<void> {
      const stableId = (platformRef as { arn?: unknown }).arn;
      if (typeof stableId === "string") {
        writtenBackTags.set(stableId, entryId);
      }
    },
  };
}
