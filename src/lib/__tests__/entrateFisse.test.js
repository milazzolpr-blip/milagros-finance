import { describe, it, expect } from "vitest";
import { isEntrataStandard, chiaveCategoria, calcolaCapacita } from "../capacitaGiornaliera";

const e = (o) => ({ tipo: "entrata", ...o });

describe("entrate fisse", () => {
  const fisse = new Set([chiaveCategoria("Entrate", "Stipendio Anna"), chiaveCategoria("Pensioni", "")]);
  it("usa le categorie segnate come fisse", () => {
    expect(isEntrataStandard(e({ macro_categoria: "Entrate", micro_categoria: "Stipendio Anna", voce: "Bonifico" }), fisse)).toBe(true);
    expect(isEntrataStandard(e({ macro_categoria: "Pensioni", micro_categoria: null }), fisse)).toBe(true);
    expect(isEntrataStandard(e({ macro_categoria: "Entrate", micro_categoria: "Vendite", voce: "stipendio" }), fisse)).toBe(false);
    expect(isEntrataStandard({ tipo: "uscita", macro_categoria: "Entrate", micro_categoria: "Stipendio Anna" }, fisse)).toBe(false);
  });
  it("senza categorie segnate riconosce dal testo", () => {
    expect(isEntrataStandard(e({ voce: "Pensione di dicembre" }))).toBe(true);
    expect(isEntrataStandard(e({ micro_categoria: "Assegno Unico" }), new Set())).toBe(true);
    expect(isEntrataStandard(e({ voce: "Vendita bici" }))).toBe(false);
  });
  it("la capacità di spesa usa solo le entrate fisse", () => {
    const tx = [
      e({ date: "2026-11-01", mese: "2026-11", importo: 3000, macro_categoria: "Entrate", micro_categoria: "Stipendio Anna" }),
      e({ date: "2026-11-02", mese: "2026-11", importo: 9000, macro_categoria: "Entrate", micro_categoria: "Vendite" }),
    ];
    const conFisse = calcolaCapacita(tx, "2026-12-01", fisse);
    const senza = calcolaCapacita(tx, "2026-12-01", new Set([chiaveCategoria("Entrate", "Vendite")]));
    expect(conFisse.baseGiornaliera).toBeLessThan(senza.baseGiornaliera);
  });
});
