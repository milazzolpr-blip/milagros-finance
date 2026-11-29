import { describe, it, expect, vi } from "vitest";
vi.mock("../supabase", () => ({ supabase: {} }));
import { detectPossibleDuplicates } from "../../components/CapitoloDetailSheet";

const t = (id, extra) => ({ id, member_id: "l", tipo: "uscita", date: "2026-06-01", importo: 10, voce: "Caffè", micro_categoria: "Bar", ...extra });

describe("detectPossibleDuplicates", () => {
  it("stessa voce, stesso importo, a un giorno: doppione", () => {
    expect([...detectPossibleDuplicates([t(1), t(2, { date: "2026-06-02" })])]).toEqual([1, 2]);
  });
  it("importi diversi non sono doppioni (prima lo erano)", () => {
    expect(detectPossibleDuplicates([t(1, { importo: 1.2 }), t(2, { importo: 2 })]).size).toBe(0);
  });
  it("persone, voci o giorni diversi non sono doppioni", () => {
    expect(detectPossibleDuplicates([t(1), t(2, { member_id: "g" })]).size).toBe(0);
    expect(detectPossibleDuplicates([t(1), t(2, { voce: "Pizza", micro_categoria: "Ristorante" })]).size).toBe(0);
    expect(detectPossibleDuplicates([t(1), t(2, { date: "2026-06-05" })]).size).toBe(0);
  });
});
