// Policy service types — LLD §8
import type { EnforcementRung } from "@uacp/shared";

/** Free-form control identifier, e.g. "UACP-PG-03". Not a closed enum in the LLD. */
export type ControlId = string;

/** What policy service returns entries as — canonical shape. */
export interface PolicyBundle {
  version: string; // e.g. "v1.0.0", "2026-08-07T12:00:00Z"
  controlIds: ControlId[];
  /** Cedar policy document — opaque to core, real in Sprint 2 */
  policies: string; // Cedar source text
}

/** Result of compiling a policy bundle for a specific platform. */
export interface CompileResult {
  /** Native artifact (e.g. IAM policy JSON, Cedar policy binary, etc.) */
  artifact: unknown;
  /** What was lost when translating to this platform's enforcement primitive. */
  lossReport: LossReportEntry[];
}

/** A single item in the loss report. */
export interface LossReportEntry {
  /** The control ID that could not be fully enforced. */
  rule: ControlId;
  /** Human-readable explanation of what was lost. */
  reason: string;
  /** The strongest enforcement rung that could be achieved for this control. */
  degradedTo: EnforcementRung;
  /** Optional compensating control description. */
  compensating: string | null;
}

/** Result of pushing a compiled artifact to a platform. */
export interface PushResult {
  status: "APPLIED" | "REJECTED";
  reason?: string;
}

/** Result of attesting to check for drift. */
export interface AttestResult {
  /** True if the platform is in sync with the last pushed policy. */
  inSync: boolean;
  /** Array of drift findings, empty if inSync is true. */
  drift: DriftFinding[];
  /** Controls that cannot be attested (e.g. missing agent on platform). */
  unattestableControls: ControlId[];
}

/** A single drift finding. */
export interface DriftFinding {
  /** The control ID that has drifted. */
  controlId: ControlId;
  /** Description of what changed. */
  description: string;
}

/** Input to the policy service's compile method. */
export interface PolicyBundleInput extends Omit<PolicyBundle, "policies"> {
  policies: unknown; // Cedar source — opaque to adapter framework, real in Sprint 2
}

/** Event emitted when a policy decision is made (for evidence). */
export interface PolicyDecisionEventInput {
  policyVersion: string;
  controlIds: ControlId[];
  decision: "ALLOW" | "DENY";
  enforcementPoint: string; // e.g. "tool-call-gateway", "mcp-server"
  principalId: string | null;
  entryId: string | null;
  delegations: string[]; // delegation IDs involved
  body: Record<string, unknown>;
}
