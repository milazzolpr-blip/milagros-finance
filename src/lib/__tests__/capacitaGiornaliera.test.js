import { describe, it, expect } from "vitest";
import { calcolaCapacita, isEntrataStandard } from "../capacitaGiornaliera";

const t = (tipo, importo, date, voce = "") => ({ tipo, importo, date, mese: date.slice(0, 7), voce });

describe("calcolaCapacita", () => {
  it("usa la media storica delle entrate fisse, non lo stipendio del mese", () => {
    // 30 giorni di storia (1-30 nov), stipendio 3000 → 100 €/g; budget novembre 3000
    const tx = [t("entrata", 3000, "2026-11-01", "Stipendio Luca"), t("entrata", 500, "2026-11-02", "Vendita bici"), t("uscita", 1000, "2026-11-05")];
    const c = calcolaCapacita(tx, "2026-11-21");
    expect(c.baseGiornaliera).toBeCloseTo(100);
    expect(c.budgetMese).toBeCloseTo(3000);
    expect(c.giorniRimanenti).toBe(10);
    expect(c.perGiornoDaQui).toBeCloseTo(200);
    expect(c.pctSpeso).toBeCloseTo(1 / 3);
  });
  it("oltre il budget: valore negativo e percentuale ferma al 100%", () => {
    const tx = [t("entrata", 300, "2026-11-01", "Stipendio"), t("uscita", 500, "2026-11-03")];
    const c = calcolaCapacita(tx, "2026-11-30");
    expect(c.perGiornoDaQui).toBeLessThan(0);
    expect(c.pctSpeso).toBe(1);
  });
  it("senza entrate fisse usa tutte le entrate", () => {
    const tx = [t("entrata", 600, "2026-11-01", "Lezioni")];
    expect(calcolaCapacita(tx, "2026-11-10").baseGiornaliera).toBeCloseTo(20);
  });
  it("riconosce stipendio e assegno unico", () => {
    expect(isEntrataStandard(t("entrata", 1, "2026-01-01", "Assegno unico"))).toBe(true);
    expect(isEntrataStandard(t("uscita", 1, "2026-01-01", "Stipendio"))).toBe(false);
  });
});
