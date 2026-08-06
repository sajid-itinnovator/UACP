import { describe, expect, it } from "vitest";
import { hashPlatformRef } from "../src/hash.js";

describe("hashPlatformRef", () => {
  it("is deterministic", () => {
    expect(hashPlatformRef("arn:aws:bedrock:agent/abc123")).toBe(
      hashPlatformRef("arn:aws:bedrock:agent/abc123"),
    );
  });

  it("differs for different stable ids", () => {
    expect(hashPlatformRef("agent-a")).not.toBe(hashPlatformRef("agent-b"));
  });

  it("produces a sha256 hex digest", () => {
    expect(hashPlatformRef("agent-a")).toMatch(/^[0-9a-f]{64}$/);
  });
});
