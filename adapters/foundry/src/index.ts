// Simulated Azure AI Foundry / Agent 365 adapter. See adapters/bedrock's
// header comment — same rationale, same contract, different fixture and
// capability posture.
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

// HLD §3.1: "Entra Agent ID gives every agent a first-class directory
// identity with Conditional Access. Do not rebuild it." Policy distribution
// is BROKERED, not NATIVE like Bedrock — Foundry compiles to Azure Policy /
// its own control plane rather than intercepting before execution.
const CAPABILITIES: Record<ControlId, Capability> = {
  "UACP-REG-02": {
    rung: "NATIVE",
    note: "Graph API agent inventory and Entra Agent ID directory objects.",
    verifiedAt: "2026-08-01T00:00:00.000Z",
  },
  "UACP-PG-03": {
    rung: "BROKERED",
    note: "Compiled to Azure Policy / Foundry control-plane config and pushed — native enforcement, drift detectable, but not a pre-execution interception point like AgentCore Gateway.",
    verifiedAt: "2026-08-01T00:00:00.000Z",
  },
  "UACP-AUD-01": {
    rung: "NATIVE",
    note: "Entra audit and sign-in logs, Azure Monitor.",
    verifiedAt: "2026-08-01T00:00:00.000Z",
  },
};

export function createFoundryAdapter(): PlatformAdapter {
  const live: FixtureEntry[] = structuredClone(loadFixtures());
  const writtenBackTags = new Map<string, string>();

  function toDiscoveredEntry(f: FixtureEntry): DiscoveredEntry {
    const tags: Record<string, string> = {};
    const written = writtenBackTags.get(f.stableId);
    if (written !== undefined) {
      tags["uacp.entry_id"] = written;
    }
    return {
      kind: f.kind,
      displayName: f.displayName,
      platformRef: { objectId: f.stableId, tenantId: "contoso-tenant" },
      platformRefHash: hashPlatformRef(f.stableId), // Entra object id — immutable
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
    id: "foundry",
    schemaVersion: 1,

    async capabilities() {
      return CAPABILITIES;
    },

    async discover(): Promise<DiscoveryResult> {
      return {
        entries: live.map(toDiscoveredEntry),
        scannedScopes: ["tenant:contoso"],
        skippedScopes: [],
      };
    },

    // Sprint 2 stubs — see adapters/bedrock/src/index.ts.
    async compile(bundle: PolicyBundleInput): Promise<CompileResult> {
      return { artifact: { platform: "foundry", bundleVersion: bundle.version }, lossReport: [] };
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
      const stableId = (platformRef as { objectId?: unknown }).objectId;
      if (typeof stableId === "string") {
        writtenBackTags.set(stableId, entryId);
      }
    },
  };
}
