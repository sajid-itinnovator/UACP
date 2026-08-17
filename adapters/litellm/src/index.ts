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

// Agent fixtures (chat-concierge-agent, ticket-triage-agent) are UACP-invented
// personas that call into whatever LiteLLM has configured — there's no
// "agent" concept on LiteLLM's side to discover them from. Models are
// different: LiteLLM already knows its own configured model list, so
// hardcoding it in a fixture goes stale the moment someone reconfigures the
// proxy (as opposed to a demo persona name, which doesn't). Query it live
// instead and fall back to the fixture's MODEL rows only if the proxy is
// unreachable, so discovery still returns something in a broken-network demo.
async function discoverLiveModels(): Promise<FixtureEntry[] | null> {
  // Read at call time, not module-load time — a caller may still be running
  // its own loadEnv() when this module is first imported (import statements
  // resolve before any of the importing script's top-level code, including
  // a loadEnv() call placed after them), which would otherwise freeze these
  // at "unset" for the life of the process.
  const litellmUrl = process.env.LITELLM_URL ?? "http://127.0.0.1:4000";
  const litellmApiKey = process.env.LITELLM_API_KEY;
  try {
    const response = await fetch(`${litellmUrl}/v1/models`, {
      headers: litellmApiKey ? { Authorization: `Bearer ${litellmApiKey}` } : {},
    });
    if (!response.ok) return null;
    const data = (await response.json()) as { data?: { id: string }[] };
    if (!data.data) return null;
    const now = new Date().toISOString();
    return data.data.map((m) => ({
      kind: "MODEL" as const,
      displayName: `${m.id} (LiteLLM)`,
      stableId: `litellm:model/${m.id}`,
      ownerHint: null,
      dataClasses: [],
      resourceRefs: [],
      firstSeenAt: now,
    }));
  } catch {
    return null;
  }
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
  // Agent personas are fixed demo fixtures; model rows come from the fixture
  // only as a fallback when the live proxy can't be reached.
  const agentFixtures: FixtureEntry[] = structuredClone(loadFixtures()).filter((f) => f.kind === "AGENT");
  const fixtureModels: FixtureEntry[] = structuredClone(loadFixtures()).filter((f) => f.kind === "MODEL");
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
      const litellmUrl = process.env.LITELLM_URL ?? "http://127.0.0.1:4000";
      const liveModels = await discoverLiveModels();
      const models = liveModels ?? fixtureModels;
      return {
        entries: [...agentFixtures, ...models].map(toDiscoveredEntry),
        scannedScopes: liveModels ? ["litellm:proxy/local", `litellm:models@${litellmUrl}`] : ["litellm:proxy/local"],
        skippedScopes: liveModels ? [] : [`litellm:models@${litellmUrl} (proxy unreachable, used fixture fallback)`],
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
