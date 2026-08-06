import { randomBytes } from "node:crypto";

/**
 * Minimal UUIDv7 (RFC 9562) generator: 48-bit millisecond timestamp,
 * version/variant bits, the rest random. LLD §2.1 specifies UUIDv7
 * specifically for entry_id/principal_id/delegation_id/decision_id —
 * "time-ordered so index locality is good" — and Node has no built-in
 * generator for it, so this fills that gap rather than quietly falling
 * back to random UUIDv4 for the identifiers the design calls out by name.
 */
export function uuidv7(): string {
  const now = BigInt(Date.now());
  const rand = randomBytes(10);

  const bytes = Buffer.alloc(16);
  bytes[0] = Number((now >> 40n) & 0xffn);
  bytes[1] = Number((now >> 32n) & 0xffn);
  bytes[2] = Number((now >> 24n) & 0xffn);
  bytes[3] = Number((now >> 16n) & 0xffn);
  bytes[4] = Number((now >> 8n) & 0xffn);
  bytes[5] = Number(now & 0xffn);

  bytes[6] = 0x70 | (rand[0]! & 0x0f); // version 7
  bytes[7] = rand[1]!;
  bytes[8] = 0x80 | (rand[2]! & 0x3f); // variant 10
  bytes[9] = rand[3]!;
  bytes[10] = rand[4]!;
  bytes[11] = rand[5]!;
  bytes[12] = rand[6]!;
  bytes[13] = rand[7]!;
  bytes[14] = rand[8]!;
  bytes[15] = rand[9]!;

  const hex = bytes.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
