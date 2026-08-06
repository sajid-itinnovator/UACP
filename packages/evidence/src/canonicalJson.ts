// Deterministic JSON serialization for the hash chain (LLD §7.1 Listing 11:
// "Canonical JSON matters: if key ordering can vary, the same record hashes
// two ways and verification produces false positives.").
//
// Demo simplification: this sorts object keys recursively and serializes
// with no extra whitespace, which is enough to make hashing deterministic
// for the JSON this system actually produces (strings, finite numbers,
// booleans, null, arrays, objects). It is not a full RFC 8785 implementation
// — it does not normalise floating-point formatting or Unicode the way the
// spec requires. Swap in a conformant library (e.g. `canonicalize`) before
// this schema is reused for increment 1, where evidence may need to be
// independently re-verified by a third party against the RFC.
export function canonicalJson(value: unknown): string {
  return serialize(value);
}

function serialize(value: unknown): string {
  if (value === null || value === undefined) {
    return "null";
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      throw new Error(`canonicalJson: non-finite number ${String(value)}`);
    }
    return JSON.stringify(value);
  }
  if (typeof value === "boolean" || typeof value === "string") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => serialize(item)).join(",")}]`;
  }
  if (typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    const body = entries
      .map(([k, v]) => `${JSON.stringify(k)}:${serialize(v)}`)
      .join(",");
    return `{${body}}`;
  }
  throw new Error(`canonicalJson: unsupported value of type ${typeof value}`);
}
