// The platform adapter contract — LLD §4.1 Listing 6, ported to TypeScript.
// "This is the most important interface in the system. Get it right and
// adding the seventh platform is a week of work; get it wrong and every new
// platform is a re-architecture."
import type { EnforcementRung, EntryKind } from "@uacp/shared";

/** Free-form control identifier, e.g. "UACP-PG-03". Not a closed enum in the LLD. */
export type ControlId = string;

export interface Capability {
  rung: EnforcementRung;
  note: string;
  verifiedAt: string; // ISO 8601 — "capabilities() must be honest and dated" (LLD §5.1)
}

/**
 * What discover() returns entries as — canonical shape, never the
 * platform's own shape. "The core never sees platform shapes" (LLD §5.3).
 */
export interface DiscoveredEntry {
  kind: EntryKind;
  displayName: string;
  platformRef: Record<string, unknown>; // opaque to the core; adapter owns the shape
  platformRefHash: string; // hex sha256 — rename-stable, see hashPlatformRef()
  /**
   * The same stable identifier platformRefHash is derived from, in plain
   * text (an ARN, an Entra object id, a bot id...). Surfaced separately so
   * identity correlation and the registry can use it directly instead of
   * parsing platform-specific fields out of `platformRef` — which would
   * put vendor-shaped logic back in the core (HLD §2.3).
   */
  nativePrincipal: string;
  ownerHint?: string | null; // best-effort source for owner derivation, not authoritative
  dataClasses?: string[];
  tags?: Record<string, string>; // includes uacp.entry_id when ASSERTED/TAG applies
  /** Tools, MCP servers, data sources this entry references — feeds identity correlation's resource_overlap signal (LLD §6.1). */
  resourceRefs?: string[];
  firstSeenAt: string;
  lastSeenAt: string;
}

export interface DiscoveryResult {
  entries: DiscoveredEntry[];
  /** Scopes actually scanned. As important as the entries (LLD §5.1). */
  scannedScopes: string[];
  /** Scopes the credential/platform could not reach — the blind-spot report. */
  skippedScopes: string[];
}

export interface PolicyBundleInput {
  version: string;
  controlIds: ControlId[];
  policies: unknown; // Cedar source — opaque to the adapter framework, real in Sprint 2
}

export interface LossReportEntry {
  rule: string;
  reason: string;
  degradedTo: EnforcementRung;
  compensating: string | null;
}

export interface CompileResult {
  artifact: unknown; // native artifact, opaque outside the adapter
  lossReport: LossReportEntry[]; // [] when nothing was lost — never undefined
}

export interface PushResult {
  status: "APPLIED" | "REJECTED";
  reason?: string;
}

export interface DriftFinding {
  controlId: ControlId;
  description: string;
}

export interface AttestResult {
  inSync: boolean;
  drift: DriftFinding[];
  unattestableControls: ControlId[];
}

export interface CollectedEvent {
  eventType: string;
  occurredAt: string;
  body: Record<string, unknown>;
}

/**
 * Six methods, no optional ones (LLD §4.1) — except `writeBack`, which is
 * genuinely optional and not part of the original six. The LLD's own
 * reconciliation pseudocode (§5.2 Listing 8) calls `adapter.write_back(...)`,
 * but the six-method contract in §4.1 never lists it — an inconsistency in
 * the source design. Modelled here as optional, matching LLD §6.2's own
 * per-platform write-back support table (Bedrock/Foundry: supported,
 * Copilot Studio: VERIFY, GitHub Copilot: UNCOVERABLE).
 */
export interface PlatformAdapter {
  readonly id: string;
  readonly schemaVersion: number;

  /** Static + probed. Cached 24h in the target design; called fresh here. */
  capabilities(): Promise<Record<ControlId, Capability>>;

  /** Idempotent — re-running over an unchanged platform must add nothing new. */
  discover(since?: string): Promise<DiscoveryResult>;

  compile(bundle: PolicyBundleInput): Promise<CompileResult>;

  /** Idempotent, all-or-nothing — must never leave a partial state. */
  push(artifact: unknown): Promise<PushResult>;

  attest(): Promise<AttestResult>;

  collect(since: string): Promise<CollectedEvent[]>;

  writeBack?(platformRef: Record<string, unknown>, entryId: string): Promise<void>;
}
