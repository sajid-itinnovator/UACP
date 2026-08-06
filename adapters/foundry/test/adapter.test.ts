import { describe, expect, it } from "vitest";
import { createFoundryAdapter } from "../src/index.js";

describe("foundry adapter", () => {
  it("declares BROKERED (not NATIVE) for tool-call authorization", async () => {
    const adapter = createFoundryAdapter();
    const caps = await adapter.capabilities();

    // Unlike Bedrock's AgentCore Gateway, Foundry compiles to its own
    // control plane rather than intercepting before execution — the
    // capability claim has to say so, not overstate to NATIVE.
    expect(caps["UACP-PG-03"]?.rung).toBe("BROKERED");
  });

  it("discovers entries in canonical shape", async () => {
    const adapter = createFoundryAdapter();
    const result = await adapter.discover();

    expect(result.entries.length).toBeGreaterThan(0);
    for (const entry of result.entries) {
      expect(entry.platformRef).toHaveProperty("objectId");
    }
  });

  it("includes the Claims Triage Assistant used for the cross-platform correlation demo", async () => {
    const adapter = createFoundryAdapter();
    const { entries } = await adapter.discover();
    const claimsAgent = entries.find((e) => e.displayName === "Claims Triage Assistant");

    expect(claimsAgent).toBeDefined();
    expect(claimsAgent?.ownerHint).toBe("alice@acme.example");
    expect(claimsAgent?.resourceRefs).toContain("tool:policy-doc-search");
  });

  it("write-back is reflected on the next discover() call", async () => {
    const adapter = createFoundryAdapter();
    const before = await adapter.discover();
    const target = before.entries[0];
    if (!target) throw new Error("fixture must have at least one entry");

    await adapter.writeBack?.(target.platformRef, "22222222-2222-2222-2222-222222222222");

    const after = await adapter.discover();
    const updated = after.entries.find((e) => e.platformRefHash === target.platformRefHash);
    expect(updated?.tags?.["uacp.entry_id"]).toBe("22222222-2222-2222-2222-222222222222");
  });
});
