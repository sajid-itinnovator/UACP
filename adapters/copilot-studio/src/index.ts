// Simulated M365 Copilot Studio adapter. See adapters/bedrock's header
// comment for the general rationale. This one is deliberately the
// "thinnest" of the three, matching LLD §4.6's warning about the real
// adapter: "will feel unsatisfying to write because most methods return
// very little; resist the urge to make it look busier than it is, since
// its honest thinness is exactly the signal the coverage matrix needs to
// carry."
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

// HLD §3.1 / LLD §4.6: Purview's detection tooling surfaces risky activity
// but does not prevent it in real time. UACP-REG-02 is VERIFY, not NATIVE —
// LLD §15.7 flags whether a service principal can even enumerate personal
// and default environments as the largest unknown in the whole system.
const CAPABILITIES: Record<ControlId, Capability> = {
  "UACP-REG-02": {
    rung: "VERIFY",
    note: "Power Platform Inventory and admin APIs enumerate managed environments; personal/default environments are unconfirmed — see skipped scopes.",
    verifiedAt: "2026-08-01T00:00:00.000Z",
  },
  "UACP-PG-03": {
    rung: "DETECTIVE",
    note: "No pre-execution tool-authorization hook exists on this platform; Purview raises an audit alert within ~15 minutes instead of blocking.",
    verifiedAt: "2026-08-01T00:00:00.000Z",
  },
  "UACP-AUD-01": {
    rung: "DETECTIVE",
    note: "Purview audit log and Power Platform admin events — detection only.",
    verifiedAt: "2026-08-01T00:00:00.000Z",
  },
};

export function createCopilotStudioAdapter(): PlatformAdapter {
  const live: FixtureEntry[] = structuredClone(loadFixtures());

  function toDiscoveredEntry(f: FixtureEntry): DiscoveredEntry {
    return {
      kind: f.kind,
      displayName: f.displayName,
      platformRef: { botId: f.stableId },
      platformRefHash: hashPlatformRef(f.stableId), // Dataverse bot record id — immutable
      nativePrincipal: f.stableId,
      ownerHint: f.ownerHint,
      dataClasses: f.dataClasses,
      resourceRefs: f.resourceRefs,
      tags: {}, // no write-back on this platform — see below
      firstSeenAt: f.firstSeenAt,
      lastSeenAt: new Date().toISOString(),
    };
  }

  return {
    id: "copilot-studio",
    schemaVersion: 1,

    async capabilities() {
      return CAPABILITIES;
    },

    async discover(): Promise<DiscoveryResult> {
      return {
        entries: live.map(toDiscoveredEntry),
        scannedScopes: ["tenant:contoso:managed-environments"],
        // The permanent, prominent gap this adapter must never quietly
        // stop reporting (LLD §15.7 / demo plan §3.1).
        skippedScopes: ["personal-environments", "default-environment"],
      };
    },

    // Sprint 2 stubs — see adapters/bedrock/src/index.ts. Compile/push are
    // close to meaningless here even once real (DETECTIVE has nothing to
    // push to), which is itself the point this adapter exists to make.
    async compile(bundle: PolicyBundleInput): Promise<CompileResult> {
      return {
        artifact: { platform: "copilot-studio", bundleVersion: bundle.version },
        lossReport: [
          {
            rule: "deny-tool-call-without-active-delegation",
            reason: "no pre-execution tool authorisation hook exists on this platform",
            degradedTo: "DETECTIVE",
            compensating: "Purview audit alert within 15 min",
          },
        ],
      };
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

    // No writeBack: LLD §6.2 marks Copilot Studio write-back as VERIFY
    // ("depends on solution and schema permissions"), not a confirmed
    // capability. Omitting the method (rather than a no-op) is the honest
    // choice — reconciliation checks `typeof adapter.writeBack ===
    // "function"` before calling it, exactly as it would for a platform
    // that turns out not to support it.
  };
}
