import { describe, expect, it } from "vitest";
import { uuidv7 } from "../src/uuidv7.js";

const UUID_SHAPE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

describe("uuidv7", () => {
  it("produces a well-formed UUID", () => {
    expect(uuidv7()).toMatch(UUID_SHAPE);
  });

  it("sets the version nibble to 7", () => {
    const id = uuidv7();
    expect(id[14]).toBe("7");
  });

  it("sets the variant bits to 10xx (8, 9, a, or b)", () => {
    const id = uuidv7();
    expect(["8", "9", "a", "b"]).toContain(id[19]);
  });

  it("is monotonically sortable by generation order (millisecond timestamp prefix)", async () => {
    const first = uuidv7();
    await new Promise((resolve) => setTimeout(resolve, 2));
    const second = uuidv7();
    expect(first < second).toBe(true);
  });

  it("does not repeat across many calls", () => {
    const ids = new Set(Array.from({ length: 1000 }, () => uuidv7()));
    expect(ids.size).toBe(1000);
  });
});
