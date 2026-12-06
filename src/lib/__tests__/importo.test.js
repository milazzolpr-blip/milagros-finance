import { describe, it, expect } from "vitest";
import { partiImporto, easeOutCubic } from "../importo";

describe("partiImporto", () => {
  it("separa intero e centesimi con il formato italiano", () => {
    expect(partiImporto(12400.5)).toEqual({ segno: "", intero: "12.400", decimali: ",50" });
    expect(partiImporto(0.07)).toEqual({ segno: "", intero: "0", decimali: ",07" });
  });
  it("gestisce i segni", () => {
    expect(partiImporto(-12.3).segno).toBe("−");
    expect(partiImporto(12.3, { segno: "piu-meno" }).segno).toBe("+");
    expect(partiImporto(-12.3, { segno: "nessuno" }).segno).toBe("");
    expect(partiImporto(0, { segno: "piu-meno" }).segno).toBe("");
  });
  it("può nascondere i centesimi a zero", () => {
    expect(partiImporto(640, { senzaZeri: true }).decimali).toBe("");
    expect(partiImporto(640.1, { senzaZeri: true }).decimali).toBe(",10");
  });
  it("arrotonda senza errori di virgola mobile", () => {
    expect(partiImporto(0.1 + 0.2)).toMatchObject({ intero: "0", decimali: ",30" });
    expect(partiImporto(-0.001).segno).toBe("");
  });
});

describe("easeOutCubic", () => {
  it("parte da 0 e arriva a 1", () => {
    expect(easeOutCubic(0)).toBe(0);
    expect(easeOutCubic(1)).toBe(1);
    expect(easeOutCubic(0.5)).toBeGreaterThan(0.5);
  });
});
