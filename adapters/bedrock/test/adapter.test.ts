import { describe, expect, it } from "vitest";
import { createBedrockAdapter } from "../src/index.js";

describe("bedrock adapter", () => {
  it("declares honest, dated capabilities for the controls it claims", async () => {
    const adapter = createBedrockAdapter();
    const caps = await adapter.capabilities();

    expect(caps["UACP-PG-03"]?.rung).toBe("NATIVE");
    expect(caps["UACP-PG-03"]?.verifiedAt).toBeTruthy();
  });

  it("discovers entries in canonical shape with scanned scopes recorded", async () => {
    const adapter = createBedrockAdapter();
    const result = await adapter.discover();

    expect(result.entries.length).toBeGreaterThan(0);
    expect(result.scannedScopes.length).toBeGreaterThan(0);
    expect(result.skippedScopes).toEqual([]);
    for (const entry of result.entries) {
      expect(entry.platformRefHash).toMatch(/^[0-9a-f]{64}$/);
      expect(entry.platformRef).toHaveProperty("arn");
    }
  });

  it("is idempotent: two consecutive scans produce the same entry set (C1)", async () => {
    const adapter = createBedrockAdapter();
    const first = await adapter.discover();
    const second = await adapter.discover();

    const firstHashes = first.entries.map((e) => e.platformRefHash).sort();
    const secondHashes = second.entries.map((e) => e.platformRefHash).sort();
    expect(secondHashes).toEqual(firstHashes);
  });

  it("includes the claims-triage-agent used for the cross-platform correlation demo", async () => {
    const adapter = createBedrockAdapter();
    const { entries } = await adapter.discover();
    const claimsAgent = entries.find((e) => e.displayName === "claims-triage-agent");

    expect(claimsAgent).toBeDefined();
    expect(claimsAgent?.ownerHint).toBe("alice@acme.example");
  });

  it("write-back is reflected on the next discover() call", async () => {
    const adapter = createBedrockAdapter();
    const before = await adapter.discover();
    const target = before.entries[0];
    if (!target) throw new Error("fixture must have at least one entry");
    expect(target.tags?.["uacp.entry_id"]).toBeUndefined();

    await adapter.writeBack?.(target.platformRef, "11111111-1111-1111-1111-111111111111");

    const after = await adapter.discover();
    const updated = after.entries.find((e) => e.platformRefHash === target.platformRefHash);
    expect(updated?.tags?.["uacp.entry_id"]).toBe("11111111-1111-1111-1111-111111111111");
  });
});
