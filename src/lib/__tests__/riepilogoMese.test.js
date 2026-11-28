import { describe, it, expect } from "vitest";
import { calcolaRiepilogo, meseDaProporre } from "../riepilogoMese";

const tx = (tipo, importo, macro, member_id = "a", extra = {}) => ({ tipo, importo, macro_categoria: macro, member_id, ...extra });

const members = [{ id: "a", display_name: "Luca" }, { id: "b", display_name: "Milagros" }];

describe("calcolaRiepilogo", () => {
  const r = calcolaRiepilogo({
    mese: "2026-10",
    oggi: "2026-11-28",
    members,
    limiti: { Casa: 500, Svago: 100 },
    tx: [
      tx("entrata", 3000, null, "a"),
      tx("uscita", 600, "Casa", "a"),
      tx("uscita", 150, "Svago", "b", { voce: "Concerto" }),
      tx("uscita", 250, "Spesa", "b"),
    ],
    txPrec: [
      tx("entrata", 3000, null, "a"),
      tx("uscita", 550, "Casa", "a"),
      tx("uscita", 40, "Svago", "b"),
      tx("uscita", 410, "Spesa", "b"),
    ],
  });

  it("totali, risparmio e tasso di risparmio", () => {
    expect(r.entrate).toBe(3000);
    expect(r.speso).toBe(1000);
    expect(r.risparmio).toBe(2000);
    expect(r.tassoRisparmio).toBeCloseTo(66.67, 1);
    expect(r.deltaSpeso).toBe(0); // 1000 vs 1000
  });

  it("mese chiuso: media su tutti i giorni del mese", () => {
    expect(r.inCorso).toBe(false);
    expect(r.mediaGiornaliera).toBeCloseTo(1000 / 31);
  });

  it("categorie in aumento e in calo, ordinate per variazione", () => {
    expect(r.inAumento.map((c) => c.macro)).toEqual(["Svago", "Casa"]);
    expect(r.inCalo.map((c) => [c.macro, c.delta])).toEqual([["Spesa", -160]]);
  });

  it("budget: percentuale e superamento", () => {
    expect(r.budget.map((b) => [b.macro, b.superato])).toEqual([["Svago", true], ["Casa", true]]);
    expect(r.budget[0].pct).toBe(150);
  });

  it("per persona e spesa più grande", () => {
    expect(r.perPersona.map((p) => [p.nome, p.speso])).toEqual([["Luca", 600], ["Milagros", 400]]);
    expect(r.spesaPiuGrande.importo).toBe(600);
  });

  it("mese in corso: media sui giorni trascorsi", () => {
    const c = calcolaRiepilogo({ mese: "2026-11", oggi: "2026-11-10", tx: [tx("uscita", 100, "Casa")], txPrec: [] });
    expect(c.inCorso).toBe(true);
    expect(c.mediaGiornaliera).toBe(10);
    expect(c.deltaSpeso).toBeNull();
    expect(c.tassoRisparmio).toBeNull();
  });

  it("ignora variazioni sotto i 10 €", () => {
    const c = calcolaRiepilogo({ mese: "2026-11", oggi: "2026-11-30", tx: [tx("uscita", 105, "Casa")], txPrec: [tx("uscita", 100, "Casa")] });
    expect(c.inAumento).toEqual([]);
  });
});

describe("meseDaProporre", () => {
  it("nei primi 10 giorni propone il mese appena chiuso, anche a gennaio", () => {
    expect(meseDaProporre("2026-12-03")).toBe("2026-11");
    expect(meseDaProporre("2027-01-10")).toBe("2026-12");
  });
  it("poi il mese in corso", () => {
    expect(meseDaProporre("2026-11-28")).toBe("2026-11");
  });
});
