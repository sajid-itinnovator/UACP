import { describe, expect, it } from "vitest";
import { canonicalJson } from "../src/canonicalJson.js";

describe("canonicalJson", () => {
  it("sorts object keys regardless of insertion order", () => {
    const a = canonicalJson({ b: 1, a: 2 });
    const b = canonicalJson({ a: 2, b: 1 });
    expect(a).toBe(b);
    expect(a).toBe('{"a":2,"b":1}');
  });

  it("sorts nested object keys recursively", () => {
    const a = canonicalJson({ outer: { z: 1, y: 2 } });
    const b = canonicalJson({ outer: { y: 2, z: 1 } });
    expect(a).toBe(b);
  });

  it("preserves array order", () => {
    expect(canonicalJson([3, 1, 2])).toBe("[3,1,2]");
  });

  it("treats undefined object values as absent, not null", () => {
    expect(canonicalJson({ a: 1, b: undefined })).toBe('{"a":1}');
  });

  it("renders explicit null as null", () => {
    expect(canonicalJson({ a: null })).toBe('{"a":null}');
  });

  it("rejects non-finite numbers so a bad record can't silently hash", () => {
    expect(() => canonicalJson({ a: Number.NaN })).toThrow();
    expect(() => canonicalJson({ a: Number.POSITIVE_INFINITY })).toThrow();
  });
});
