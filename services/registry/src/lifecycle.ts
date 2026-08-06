// Lifecycle state machine — LLD §5.3. "The state machine lives in one
// module with an exhaustive transition table; scattering the guards across
// handlers is how a governance system ends up with an agent in production
// that was never approved."
import type { LifecycleState, RiskTier } from "@uacp/shared";

const ALLOWED_TRANSITIONS: Record<LifecycleState, LifecycleState[]> = {
  PROPOSED: ["APPROVED"],
  APPROVED: ["ACTIVE"],
  ACTIVE: ["DEPRECATED", "DECOMMISSIONED"],
  DEPRECATED: ["ACTIVE", "DECOMMISSIONED"],
  DECOMMISSIONED: [],
};

export class IllegalTransitionError extends Error {
  readonly code = "REG_ILLEGAL_TRANSITION";

  constructor(
    readonly from: LifecycleState,
    readonly to: LifecycleState,
    readonly permitted: LifecycleState[],
  ) {
    super(
      `illegal lifecycle transition ${from} -> ${to}; permitted from ${from}: ${
        permitted.length > 0 ? permitted.join(", ") : "(none — terminal state)"
      }`,
    );
    this.name = "IllegalTransitionError";
  }
}

export function assertTransitionAllowed(from: LifecycleState, to: LifecycleState): void {
  const permitted = ALLOWED_TRANSITIONS[from];
  if (!permitted.includes(to)) {
    throw new IllegalTransitionError(from, to, permitted);
  }
}

export interface GuardResult {
  allowed: boolean;
  reason?: string;
}

/** PROPOSED → APPROVED: tier and owner set; T2+ additionally needs a recorded approver. */
export function guardApprove(ctx: {
  riskTier: RiskTier | null;
  ownerPrincipal: string | null;
  approverRecorded: boolean;
}): GuardResult {
  if (!ctx.riskTier) return { allowed: false, reason: "risk tier not set" };
  if (!ctx.ownerPrincipal) return { allowed: false, reason: "owner not set" };
  if ((ctx.riskTier === "T2" || ctx.riskTier === "T3") && !ctx.approverRecorded) {
    return { allowed: false, reason: "T2+ requires a recorded approver" };
  }
  return { allowed: true };
}

/**
 * A discovered entry's starting state. Deliberately ACTIVE, not PROPOSED —
 * "the thing is already running, and modelling it otherwise would make the
 * ACTIVE count understate production" (LLD §5.3).
 */
export function initialStateForOrigin(origin: "SUBMITTED" | "DISCOVERED" | "BOTH"): LifecycleState {
  return origin === "SUBMITTED" ? "PROPOSED" : "ACTIVE";
}
