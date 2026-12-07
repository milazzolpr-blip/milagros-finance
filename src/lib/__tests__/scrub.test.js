import { describe, it, expect } from "vitest";
import { indiceDaPosizione } from "../scrub";

describe("indiceDaPosizione", () => {
  it("barre: ogni colonna occupa una fetta uguale", () => {
    expect(indiceDaPosizione(0, 300, 6)).toBe(0);
    expect(indiceDaPosizione(49, 300, 6)).toBe(0);
    expect(indiceDaPosizione(50, 300, 6)).toBe(1);
    expect(indiceDaPosizione(299, 300, 6)).toBe(5);
  });
  it("punti: il più vicino lungo la linea", () => {
    expect(indiceDaPosizione(0, 300, 4, "punti")).toBe(0);
    expect(indiceDaPosizione(140, 300, 4, "punti")).toBe(1);
    expect(indiceDaPosizione(300, 300, 4, "punti")).toBe(3);
  });
  it("resta dentro i limiti anche col dito fuori dal grafico", () => {
    expect(indiceDaPosizione(-40, 300, 6)).toBe(0);
    expect(indiceDaPosizione(900, 300, 6)).toBe(5);
    expect(indiceDaPosizione(10, 300, 0)).toBeNull();
  });
});
