import { describe, expect, it } from "vitest";
import { createLitellmAdapter } from "../src/index.js";

describe("litellm adapter", () => {
  it("declares honest, dated capabilities for the controls it claims", async () => {
    const adapter = createLitellmAdapter();
    const caps = await adapter.capabilities();

    expect(caps["UACP-PG-03"]?.rung).toBe("BROKERED");
    expect(caps["UACP-PG-03"]?.verifiedAt).toBeTruthy();
  });

  it("discovers entries in canonical shape with scanned scopes recorded", async () => {
    const adapter = createLitellmAdapter();
    const result = await adapter.discover();

    expect(result.entries.length).toBeGreaterThan(0);
    expect(result.scannedScopes.length).toBeGreaterThan(0);
    expect(result.skippedScopes).toEqual([]);
    for (const entry of result.entries) {
      expect(entry.platformRefHash).toMatch(/^[0-9a-f]{64}$/);
      expect(entry.platformRef).toHaveProperty("agentRef");
    }
  });

  it("is idempotent: two consecutive scans produce the same entry set (C1)", async () => {
    const adapter = createLitellmAdapter();
    const first = await adapter.discover();
    const second = await adapter.discover();

    const firstHashes = first.entries.map((e) => e.platformRefHash).sort();
    const secondHashes = second.entries.map((e) => e.platformRefHash).sort();
    expect(secondHashes).toEqual(firstHashes);
  });

  it("includes the two demo agents", async () => {
    const adapter = createLitellmAdapter();
    const { entries } = await adapter.discover();

    expect(entries.find((e) => e.displayName === "chat-concierge-agent")).toBeDefined();
    expect(entries.find((e) => e.displayName === "ticket-triage-agent")).toBeDefined();
  });

  it("write-back is reflected on the next discover() call", async () => {
    const adapter = createLitellmAdapter();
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
