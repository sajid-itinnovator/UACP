import { describe, expect, it } from "vitest";
import {
  assertTransitionAllowed,
  guardApprove,
  IllegalTransitionError,
  initialStateForOrigin,
} from "../src/lifecycle.js";

describe("lifecycle transitions", () => {
  it("allows PROPOSED -> APPROVED", () => {
    expect(() => assertTransitionAllowed("PROPOSED", "APPROVED")).not.toThrow();
  });

  it("allows ACTIVE -> DECOMMISSIONED (kill switch, immediate)", () => {
    expect(() => assertTransitionAllowed("ACTIVE", "DECOMMISSIONED")).not.toThrow();
  });

  it("rejects DECOMMISSIONED -> anything (terminal state)", () => {
    expect(() => assertTransitionAllowed("DECOMMISSIONED", "ACTIVE")).toThrow(IllegalTransitionError);
  });

  it("rejects skipping straight from PROPOSED to ACTIVE", () => {
    expect(() => assertTransitionAllowed("PROPOSED", "ACTIVE")).toThrow(IllegalTransitionError);
  });

  it("rejects PROPOSED -> DECOMMISSIONED (must go through the real states)", () => {
    expect(() => assertTransitionAllowed("PROPOSED", "DECOMMISSIONED")).toThrow(IllegalTransitionError);
  });

  it("error carries the permitted set for the REG_ILLEGAL_TRANSITION response", () => {
    try {
      assertTransitionAllowed("PROPOSED", "ACTIVE");
      expect.unreachable();
    } catch (err) {
      expect(err).toBeInstanceOf(IllegalTransitionError);
      const e = err as IllegalTransitionError;
      expect(e.code).toBe("REG_ILLEGAL_TRANSITION");
      expect(e.permitted).toEqual(["APPROVED"]);
    }
  });
});

describe("guardApprove", () => {
  it("blocks approval with no risk tier", () => {
    const result = guardApprove({ riskTier: null, ownerPrincipal: "alice@acme.example", approverRecorded: false });
    expect(result.allowed).toBe(false);
    expect(result.reason).toMatch(/tier/);
  });

  it("blocks approval with no owner", () => {
    const result = guardApprove({ riskTier: "T1", ownerPrincipal: null, approverRecorded: false });
    expect(result.allowed).toBe(false);
    expect(result.reason).toMatch(/owner/);
  });

  it("allows T0/T1 approval without an approver", () => {
    const result = guardApprove({ riskTier: "T1", ownerPrincipal: "alice@acme.example", approverRecorded: false });
    expect(result.allowed).toBe(true);
  });

  it("blocks T2+ approval without a recorded approver", () => {
    const result = guardApprove({ riskTier: "T2", ownerPrincipal: "alice@acme.example", approverRecorded: false });
    expect(result.allowed).toBe(false);
    expect(result.reason).toMatch(/approver/);
  });

  it("allows T2+ approval with a recorded approver", () => {
    const result = guardApprove({ riskTier: "T3", ownerPrincipal: "alice@acme.example", approverRecorded: true });
    expect(result.allowed).toBe(true);
  });
});

describe("initialStateForOrigin", () => {
  it("discovered entries start ACTIVE, not PROPOSED", () => {
    expect(initialStateForOrigin("DISCOVERED")).toBe("ACTIVE");
  });

  it("submitted entries start PROPOSED", () => {
    expect(initialStateForOrigin("SUBMITTED")).toBe("PROPOSED");
  });
});
