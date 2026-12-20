import { describe, it, expect } from "vitest";
import { rilevaRicorrenti, riepilogoRadar, chiaveVoce } from "../radar";
import { entrateAttese, spesaGiornaliera, previsione30, usciteAttese } from "../previsione30";
import { chiaveCategoria } from "../capacitaGiornaliera";

const oggi = "2026-12-20";
const u = (voce, date, importo, extra = {}) => ({ tipo: "uscita", voce, date, importo, ...extra });
const ogniMese = (voce, importi, giorno = "09", anno = 2026, meseIniziale = 12 - importi.length + 1) =>
  importi.map((imp, i) => u(voce, `${anno}-${String(meseIniziale + i).padStart(2, "0")}-${giorno}`, imp));

describe("chiaveVoce", () => {
  it("unisce le varianti dello stesso nome", () => {
    expect(chiaveVoce("Disney +")).toBe("disney");
    expect(chiaveVoce("disney")).toBe("disney");
    expect(chiaveVoce("Bolletta luce marzo 2026")).toBe("bolletta luce");
  });
});

describe("rilevaRicorrenti", () => {
  it("riconosce gli abbonamenti mensili, anche con un mese saltato", () => {
    const tx = [...ogniMese("Google One", [2.99, 2.99, 2.99, 2.99, 2.99, 2.99]),
      u("Disney +", "2026-06-11", 6.99), u("Disney", "2026-07-11", 6.99), u("Disney", "2026-09-11", 6.99), u("Disney +", "2026-10-11", 6.99), u("Disney", "2026-11-11", 6.99), u("Disney", "2026-12-11", 6.99)];
    const r = rilevaRicorrenti(tx, oggi);
    const g = r.find((x) => x.chiave === "google one");
    expect(g).toMatchObject({ frequenza: "mensile", importo: 2.99, attivo: true, prossima: "2027-01-08" });
    expect(g.costoAnnuo).toBeCloseTo(35.88, 1);
    expect(r.find((x) => x.chiave === "disney")).toMatchObject({ frequenza: "mensile", gruppo: "abbonamenti" });
  });
  it("non scambia per abbonamento un'abitudine a prezzo fisso ma irregolare", () => {
    const tx = ["2026-09-02", "2026-09-05", "2026-09-30", "2026-10-04", "2026-11-20", "2026-11-26"].map((d) => u("Caffè con Lina", d, 2));
    expect(rilevaRicorrenti(tx, oggi)).toHaveLength(0);
  });
  it("scarta gli importi troppo diversi (spesa al mercato)", () => {
    const tx = ogniMese("Mercato", [20, 55, 31, 80, 12, 64]);
    expect(rilevaRicorrenti(tx, oggi)).toHaveLength(0);
  });
  it("segnala gli aumenti e gli abbonamenti fermi", () => {
    const tx = [...ogniMese("Netflix", [12.99, 12.99, 12.99, 13.99]), ...ogniMese("Now Entertainment", [5.99, 5.99, 5.99, 5.99], "02", 2026, 2)];
    const r = rilevaRicorrenti(tx, oggi);
    expect(r.find((x) => x.chiave === "netflix").aumento).toEqual({ da: 12.99, a: 13.99, quando: "2026-12-09" });
    const now = r.find((x) => x.chiave === "now entertainment");
    expect(now.attivo).toBe(false);
    expect(now.prossima).toBeNull();
    const tot = riepilogoRadar(r, oggi);
    expect(tot).toMatchObject({ attivi: 1, aumentati: 1, fermi: 1 });
  });
  it("riconosce le bollette ogni due mesi", () => {
    const tx = ["2026-02-14", "2026-04-15", "2026-06-14", "2026-08-16", "2026-10-15"].map((d, i) => u("Bolletta luce", d, [98, 110, 92, 105, 101][i], { micro_categoria: "Casa - Luce" }));
    expect(rilevaRicorrenti(tx, oggi)[0]).toMatchObject({ frequenza: "bimestrale", gruppo: "casa", attivo: true });
  });
});

describe("prossimi 30 giorni", () => {
  const fisse = new Set([chiaveCategoria("Entrate", "Stipendio Anna")]);
  const stipendi = ["2026-09-27", "2026-10-27", "2026-11-26"].map((d) => ({ tipo: "entrata", date: d, importo: 1800, macro_categoria: "Entrate", micro_categoria: "Stipendio Anna", voce: "Stipendio" }));

  it("prevede lo stipendio nel suo giorno abituale", () => {
    expect(entrateAttese(stipendi, oggi, fisse)).toEqual([{ data: "2026-12-27", importo: 1800, voce: "Stipendio Anna", tipo: "entrata" }]);
  });
  it("se lo stipendio del mese è già arrivato, aspetta il mese dopo", () => {
    const tx = [...stipendi, { ...stipendi[0], date: "2026-12-10" }];
    expect(entrateAttese(tx, oggi, fisse, 40).map((e) => e.data)).toEqual(["2027-01-27"]);
  });
  it("spesa giornaliera senza ricorrenti ed eccezioni", () => {
    const tx = [u("Spesa", "2026-12-01", 90), u("Netflix", "2026-12-09", 13.99), u("Divano", "2026-11-15", 900)];
    expect(spesaGiornaliera(tx, oggi, new Set(["netflix"]))).toBe(1);
  });
  it("trova il giorno più basso e non conta due volte scadenze e ricorrenti", () => {
    const ricorrenti = [{ voce: "Rata condominio", attivo: true, prossima: "2026-12-26", frequenza: "trimestrale", importo: 146 }, { voce: "Google One", attivo: true, prossima: "2027-01-08", frequenza: "mensile", importo: 2.99 }];
    const scadenze = [{ titolo: "Condominio", importo: 146, data_scadenza: "2026-12-26", stato: "da_pagare" }];
    const uscite = usciteAttese(ricorrenti, scadenze, oggi);
    expect(uscite.map((e) => e.voce)).toEqual(["Condominio", "Google One"]);
    const p = previsione30(500, oggi, { eventi: [...uscite, { data: "2026-12-27", importo: 1800, tipo: "entrata" }], spesaAlGiorno: 20 });
    expect(p.minimo.data).toBe("2026-12-26");
    expect(p.minimo.saldo).toBe(500 - 6 * 20 - 146);
    expect(p.giorni).toHaveLength(31);
  });
});
