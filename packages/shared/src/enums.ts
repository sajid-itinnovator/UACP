// Canonical enumerations, ported from LLD Appendix A. These are a type in
// the codebase (HLD §2.2), not documentation — every service imports from
// here rather than re-declaring its own copy.

export const ENTRY_KINDS = [
  "AGENT",
  "SKILL",
  "TOOL",
  "MCP_SERVER",
  "MODEL",
  "PROMPT_TEMPLATE",
] as const;
export type EntryKind = (typeof ENTRY_KINDS)[number];

export const RISK_TIERS = ["T0", "T1", "T2", "T3"] as const;
export type RiskTier = (typeof RISK_TIERS)[number];

export const LIFECYCLE_STATES = [
  "PROPOSED",
  "APPROVED",
  "ACTIVE",
  "DEPRECATED",
  "DECOMMISSIONED",
] as const;
export type LifecycleState = (typeof LIFECYCLE_STATES)[number];

export const ENTRY_ORIGINS = ["SUBMITTED", "DISCOVERED", "BOTH"] as const;
export type EntryOrigin = (typeof ENTRY_ORIGINS)[number];

// Weakest to strongest, exactly as ordered in LLD §1.2 — a constant in code,
// not a convention in prose.
export const ENFORCEMENT_RUNGS = [
  "UNCOVERABLE",
  "VERIFY",
  "DETECTIVE",
  "RUNTIME_SDK",
  "BROKERED",
  "INTERCEPTED",
  "NATIVE",
] as const;
export type EnforcementRung = (typeof ENFORCEMENT_RUNGS)[number];

const RUNG_RANK: Record<EnforcementRung, number> = Object.fromEntries(
  ENFORCEMENT_RUNGS.map((rung, index) => [rung, index]),
) as Record<EnforcementRung, number>;

/** Weakest rung wins — the enterprise-wide claim is bounded by it (HLD §2.2). */
export function weakestRung(rungs: EnforcementRung[]): EnforcementRung {
  if (rungs.length === 0) {
    throw new Error("weakestRung() requires at least one rung");
  }
  return rungs.reduce((weakest, rung) =>
    RUNG_RANK[rung] < RUNG_RANK[weakest] ? rung : weakest,
  );
}

export const FINDING_TYPES = [
  "UNOWNED",
  "UNAPPROVED",
  "MISSING",
  "DRIFT",
  "STALE_ATTESTATION",
  "UNREGISTERED",
  "MANIFEST_CHANGED",
  "SCOPE_ESCALATION",
] as const;
export type FindingType = (typeof FINDING_TYPES)[number];

export const FINDING_STATES = ["OPEN", "ACKNOWLEDGED", "RESOLVED", "ACCEPTED"] as const;
export type FindingState = (typeof FINDING_STATES)[number];

export const EVENT_TYPES = [
  "POLICY_DECISION",
  "REGISTRY_CHANGE",
  "DISCOVERY_FINDING",
  "DRIFT_FINDING",
  "ATTESTATION",
  "LIFECYCLE_TRANSITION",
  "EXCEPTION_GRANTED",
  "EVAL_RESULT",
  "ACCESS_TO_EVIDENCE",
  "KILL_SWITCH_ACTIVATED",
] as const;
export type EventType = (typeof EVENT_TYPES)[number];

export const LINK_METHODS = ["ASSERTED", "TAG", "HEURISTIC", "NONE"] as const;
export type LinkMethod = (typeof LINK_METHODS)[number];

export const LINK_METHOD_CONFIDENCE: Record<Exclude<LinkMethod, "HEURISTIC">, number> = {
  ASSERTED: 1.0,
  TAG: 0.95,
  NONE: 0.0,
};

export const ATTESTATION_STATES = ["IN_SYNC", "DRIFT", "STALE", "UNATTESTABLE"] as const;
export type AttestationState = (typeof ATTESTATION_STATES)[number];

export const POLICY_DEPLOYMENT_STATES = [
  "PENDING",
  "APPLIED",
  "REJECTED",
  "SUPERSEDED",
] as const;
export type PolicyDeploymentState = (typeof POLICY_DEPLOYMENT_STATES)[number];
