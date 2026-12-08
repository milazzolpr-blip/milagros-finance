import { describe, it, expect } from "vitest";
import { chiaveInByte } from "../push";

describe("chiaveInByte", () => {
  it("converte la chiave base64url in byte", () => {
    // "AQID" = [1, 2, 3]; con caratteri url-safe e senza padding
    expect(Array.from(chiaveInByte("AQID"))).toEqual([1, 2, 3]);
    expect(Array.from(chiaveInByte("-_8"))).toEqual([251, 255]);
  });
});
