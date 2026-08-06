import { describe, expect, it } from "vitest";
import { createCopilotStudioAdapter } from "../src/index.js";

describe("copilot-studio adapter", () => {
  it("declares DETECTIVE, not NATIVE, for tool-call authorization", async () => {
    const adapter = createCopilotStudioAdapter();
    const caps = await adapter.capabilities();

    expect(caps["UACP-PG-03"]?.rung).toBe("DETECTIVE");
  });

  it("always reports personal/default environments as skipped scopes", async () => {
    const adapter = createCopilotStudioAdapter();
    const result = await adapter.discover();

    expect(result.skippedScopes).toContain("personal-environments");
    expect(result.skippedScopes).toContain("default-environment");
  });

  it("does not offer writeBack — write-back support here is unconfirmed (VERIFY), not assumed", () => {
    const adapter = createCopilotStudioAdapter();
    expect(adapter.writeBack).toBeUndefined();
  });

  it("compile() reports the known DETECTIVE degradation with a compensating control", async () => {
    const adapter = createCopilotStudioAdapter();
    const result = await adapter.compile({
      version: "policies@test",
      controlIds: ["UACP-PG-03"],
      policies: {},
    });

    expect(result.lossReport).not.toEqual([]);
    expect(result.lossReport[0]?.degradedTo).toBe("DETECTIVE");
    expect(result.lossReport[0]?.compensating).toBeTruthy();
  });
});
