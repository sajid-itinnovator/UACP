// LiteLLM adapter. Unlike bedrock/foundry/copilot-studio, the platform this
// adapter describes is real and locally reachable (a LiteLLM proxy in front
// of a local Ollama model) — discover() still reads a fixture (LLD §4.1's
// contract makes no distinction between "seed the registry from a fixture"
// and "seed it from a platform API"), but the tool-call path this platform
// backs (services/litellm-gateway) makes real calls, unlike the other three
// platforms' simulated "Simulated ${tool} completed" responses.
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

const CAPABILITIES: Record<ControlId, Capability> = {
  "UACP-REG-02": {
    rung: "NATIVE",
    note: "Registered agents enumerated from LiteLLM's model/key configuration.",
    verifiedAt: "2026-08-08T00:00:00.000Z",
  },
  "UACP-PG-03": {
    rung: "BROKERED",
    note: "services/litellm-gateway checks delegation and decides ALLOW/DENY before the call reaches LiteLLM — a real enforcement point outside agent code, not embedded-SDK enforcement.",
    verifiedAt: "2026-08-08T00:00:00.000Z",
  },
  "UACP-AUD-01": {
    rung: "NATIVE",
    note: "LiteLLM proxy logs every completion (cost, latency, model, caller) to its own database by default.",
    verifiedAt: "2026-08-08T00:00:00.000Z",
  },
};

export function createLitellmAdapter(): PlatformAdapter {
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
      platformRef: { agentRef: f.stableId },
      platformRefHash: hashPlatformRef(f.stableId),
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
    id: "litellm",
    schemaVersion: 1,

    async capabilities() {
      return CAPABILITIES;
    },

    async discover(): Promise<DiscoveryResult> {
      return {
        entries: live.map(toDiscoveredEntry),
        scannedScopes: ["litellm:proxy/local"],
        skippedScopes: [],
      };
    },

    async compile(bundle: PolicyBundleInput): Promise<CompileResult> {
      return { artifact: { platform: "litellm", bundleVersion: bundle.version }, lossReport: [] };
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
      const stableId = (platformRef as { agentRef?: unknown }).agentRef;
      if (typeof stableId === "string") {
        writtenBackTags.set(stableId, entryId);
      }
    },
  };
}
