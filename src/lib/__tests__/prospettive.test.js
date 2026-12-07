import { describe, it, expect } from "vitest";
import { quantile, pendenza, storiaMensile, baseProiezione, proiezione, straordinarieDaScadenze, primoSottoZero, quoteEntrate, rischi, proveDiStress, saldoAttuale } from "../prospettive";
import { addMonthsToMonth } from "../date";

const oggi = "2026-12-07";

// 12 mesi completi (dic 2025 – nov 2026): entrate 3000 da "l", uscite 2500 (+ in alcuni mesi di più).
function storiaFinta({ entrate = 3000, uscite = 2500, extra = {} } = {}) {
  const tx = [];
  for (let i = 12; i >= 1; i--) {
    const mese = addMonthsToMonth("2026-12", -i);
    tx.push({ mese, date: `${mese}-05`, tipo: "entrata", importo: entrate, member_id: "l" });
    tx.push({ mese, date: `${mese}-10`, tipo: "uscita", importo: uscite + (extra[mese] || 0), member_id: "g" });
  }
  return tx;
}

describe("strumenti statistici", () => {
  it("quantile e pendenza", () => {
    expect(quantile([1, 2, 3, 4, 5], 0.5)).toBe(3);
    expect(quantile([0, 10], 0.25)).toBe(2.5);
    expect(pendenza([10, 20, 30, 40])).toBeCloseTo(10);
    expect(pendenza([5, 5])).toBe(0);
  });
});

describe("storia e base", () => {
  it("usa solo i mesi completi con movimenti", () => {
    const tx = [...storiaFinta(), { mese: "2026-12", date: "2026-12-01", tipo: "uscita", importo: 999 }];
    const s = storiaMensile(tx, oggi);
    expect(s).toHaveLength(12);
    expect(s[s.length - 1].mese).toBe("2026-11");
    expect(s[0].netto).toBe(500);
  });
  it("senza almeno 3 mesi non proietta", () => {
    expect(baseProiezione(storiaFinta().slice(-4), oggi)).toBeNull();
  });
  it("calcola medie e scarti", () => {
    const b = baseProiezione(storiaFinta({ extra: { "2026-03": 1000, "2026-06": 1000 } }), oggi);
    expect(b.E).toBe(3000);
    expect(b.U).toBeCloseTo(2500 + 2000 / 12);
    expect(b.scartoGiu).toBeLessThanOrEqual(0);
    expect(b.mesiInRosso).toBe(2);
  });
});

describe("proiezione", () => {
  const base = baseProiezione(storiaFinta(), oggi);
  it("con una storia regolare le tre curve coincidono, a parte l'inflazione nel prudente", () => {
    const p = proiezione(base, 10000, oggi);
    expect(p).toHaveLength(25);
    expect(p[0].atteso).toBe(10000);
    expect(p[12].atteso).toBeCloseTo(16000);
    expect(p[12].ottimista).toBeCloseTo(16000);
    expect(p[12].prudente).toBeLessThan(p[12].atteso);
    expect(p[6].mese).toBe("2027-06");
  });
  it("il simulatore aggiunge il risparmio in più ogni mese", () => {
    expect(proiezione(base, 0, oggi, { extraMensile: 100 })[24].atteso).toBeCloseTo(24 * 600);
  });
  it("toglie le uscite straordinarie nel loro mese", () => {
    const p = proiezione(base, 0, oggi, { straordinarie: [{ mese: "2027-03", importo: 2000 }] });
    expect(p[2].atteso).toBeCloseTo(1000);
    expect(p[3].atteso).toBeCloseTo(-500);
    expect(primoSottoZero(p, "atteso").mese).toBe("2027-03");
  });
});

describe("scadenze straordinarie", () => {
  it("prende solo le singole da pagare entro l'orizzonte; le scadute vanno al mese prossimo", () => {
    const s = straordinarieDaScadenze([
      { titolo: "Bollo", importo: 200, data_scadenza: "2027-04-10", ricorrenza: "nessuna", stato: "da_pagare" },
      { titolo: "Vecchia", importo: 50, data_scadenza: "2026-11-01", ricorrenza: "nessuna", stato: "da_pagare" },
      { titolo: "Mutuo", importo: 500, data_scadenza: "2027-01-01", ricorrenza: "mensile", stato: "da_pagare" },
      { titolo: "Pagata", importo: 70, data_scadenza: "2027-02-01", ricorrenza: "nessuna", stato: "pagato" },
      { titolo: "Lontana", importo: 70, data_scadenza: "2030-02-01", ricorrenza: "nessuna", stato: "da_pagare" },
    ], oggi);
    expect(s.map((x) => [x.titolo, x.mese])).toEqual([["Bollo", "2027-04"], ["Vecchia", "2027-01"]]);
  });
});

describe("rischi e prove di stress", () => {
  it("segnala cuscinetto sottile, entrate concentrate e costi fissi", () => {
    const tx = storiaFinta();
    const base = baseProiezione(tx, oggi);
    const saldo = 4000;
    const punti = proiezione(base, saldo, oggi);
    const quote = quoteEntrate(tx, oggi);
    expect(quote[0]).toMatchObject({ memberId: "l", quota: 1 });
    const r = rischi({ base, saldo, punti, fissiMensili: 1600, quote, nomi: { l: "Luca" } });
    const ids = r.map((x) => x.id);
    expect(ids).toContain("cuscinetto");
    expect(r.find((x) => x.id === "cuscinetto").livello).toBe("alto");
    expect(r.find((x) => x.id === "fissi").livello).toBe("alto");
    expect(r.find((x) => x.id === "dipendenza").testo).toContain("Luca");
    expect(r[0].livello).toBe("alto");
  });
  it("avvisa quando il saldo atteso va sotto zero", () => {
    const tx = storiaFinta({ entrate: 2000, uscite: 2500 });
    const base = baseProiezione(tx, oggi);
    const r = rischi({ base, saldo: 1000, punti: proiezione(base, 1000, oggi) });
    expect(r.find((x) => x.id === "esaurimento")).toMatchObject({ livello: "alto", mese: "2027-03" });
  });
  it("le prove di stress peggiorano il saldo a 12 mesi", () => {
    const tx = storiaFinta();
    const base = baseProiezione(tx, oggi);
    const s = proveDiStress(base, saldoAttuale(tx), oggi, { entrataPrincipale: 3000 });
    expect(s.normale).toBeCloseTo(6000 + 6000);
    expect(s.prove.find((p) => p.id === "spese10").differenza).toBeCloseTo(-3000);
    expect(s.prove.find((p) => p.id === "imprevisto").differenza).toBeCloseTo(-3000);
    expect(s.prove.find((p) => p.id === "stop3").differenza).toBeCloseTo(-9000);
  });
});
