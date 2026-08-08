// Basic test for policy package
import { describe, expect, test } from "vitest";
import { compilePolicyBundle } from "../src/compile.js";
import type { PolicyBundleInput } from "../src/types.js";

describe("Policy Service", () => {
  test("compilePolicyBundle returns expected structure", async () => {
    const bundle: PolicyBundleInput = {
      version: "v1.0.0",
      controlIds: ["UACP-PG-03", "UACP-IAM-01"],
      policies: 'permit (principal, action, resource) when { true };',
    };

    const result = await compilePolicyBundle(bundle);

    expect(result).toHaveProperty("artifact");
    expect(result).toHaveProperty("lossReport");
    expect(Array.isArray(result.lossReport)).toBe(true);
    expect(result.lossReport.length).toBe(0); // Stub returns no loss
  });
});