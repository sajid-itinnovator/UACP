import { describe, expect, it } from "vitest";
import { heuristicMatch, type MatchableEntry } from "../src/heuristicMatch.js";

function entry(overrides: Partial<MatchableEntry>): MatchableEntry {
  return {
    entryId: "entry-1",
    kind: "AGENT",
    platform: "bedrock",
    displayName: "some-agent",
    ownerHint: null,
    firstSeenAt: "2026-07-20T09:00:00.000Z",
    resourceRefs: [],
    ...overrides,
  };
}

describe("heuristicMatch", () => {
  it("scores highly for a same-owner, same-day, similarly-named cross-platform pair", () => {
    const obj = entry({
      entryId: "foundry-1",
      platform: "foundry",
      displayName: "Claims Triage Assistant",
      ownerHint: "alice@acme.example",
      firstSeenAt: "2026-07-20T14:00:00.000Z",
      resourceRefs: ["tool:policy-doc-search", "datasource:crm"],
    });
    const candidate = entry({
      entryId: "bedrock-1",
      platform: "bedrock",
      displayName: "claims-triage-agent",
      ownerHint: "alice@acme.example",
      firstSeenAt: "2026-07-20T09:00:00.000Z",
      resourceRefs: ["tool:policy-doc-search", "datasource:crm"],
    });

    const result = heuristicMatch(obj, [candidate]);

    expect(result.candidate?.entryId).toBe("bedrock-1");
    expect(result.score).toBeGreaterThanOrEqual(0.5);
    expect(result.score).toBeLessThan(1); // naming_convention never contributes in the demo
  });

  it("never matches a candidate on the same platform (already handled by exact hash matching)", () => {
    const obj = entry({ platform: "bedrock", displayName: "claims-triage-agent" });
    const samePlatform = entry({
      entryId: "bedrock-2",
      platform: "bedrock",
      displayName: "claims-triage-agent",
    });

    const result = heuristicMatch(obj, [samePlatform]);
    expect(result.candidate).toBeNull();
  });

  it("never matches a candidate of a different kind", () => {
    const obj = entry({ kind: "AGENT", platform: "foundry", displayName: "claims-triage-agent" });
    const wrongKind = entry({ kind: "TOOL", platform: "bedrock", displayName: "claims-triage-agent" });

    const result = heuristicMatch(obj, [wrongKind]);
    expect(result.candidate).toBeNull();
  });

  it("returns no match when there is no signal at all in common", () => {
    const obj = entry({ platform: "foundry", displayName: "zzz-completely-unrelated" });
    const candidate = entry({
      entryId: "bedrock-1",
      platform: "bedrock",
      displayName: "another-thing-entirely",
      firstSeenAt: "2025-01-01T00:00:00.000Z",
    });

    const result = heuristicMatch(obj, [candidate]);
    expect(result.score).toBeLessThan(0.5);
  });

  it("refuses to pick a winner between two near-tied candidates (ambiguity guard)", () => {
    const obj = entry({ platform: "foundry", displayName: "support-bot", ownerHint: "alice@acme.example" });
    const candidateA = entry({
      entryId: "bedrock-a",
      platform: "bedrock",
      displayName: "support-bot-a",
      ownerHint: "alice@acme.example",
    });
    const candidateB = entry({
      entryId: "bedrock-b",
      platform: "bedrock",
      displayName: "support-bot-b",
      ownerHint: "alice@acme.example",
    });

    const result = heuristicMatch(obj, [candidateA, candidateB]);

    // Both candidates score identically here (same owner, same near-identical
    // name distance) — within the 0.1 margin, so neither should win silently.
    expect(result.candidate).toBeNull();
    expect(result.score).toBe(0);
  });

  it("picks a clear winner when one candidate is decisively better", () => {
    const obj = entry({ platform: "foundry", displayName: "claims-triage-agent", ownerHint: "alice@acme.example" });
    const goodCandidate = entry({
      entryId: "bedrock-good",
      platform: "bedrock",
      displayName: "claims-triage-agent",
      ownerHint: "alice@acme.example",
      resourceRefs: ["tool:policy-doc-search"],
    });
    const badCandidate = entry({
      entryId: "bedrock-bad",
      platform: "bedrock",
      displayName: "totally-unrelated-bot",
      ownerHint: null,
      firstSeenAt: "2020-01-01T00:00:00.000Z",
    });

    const result = heuristicMatch(obj, [goodCandidate, badCandidate]);
    expect(result.candidate?.entryId).toBe("bedrock-good");
  });
});
