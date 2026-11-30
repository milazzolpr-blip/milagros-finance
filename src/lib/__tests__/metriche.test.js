import { describe, it, expect } from "vitest";
import { mesiCompleti, tassoRisparmio, classificaSpesa, regola503020, fondoEmergenza, proiezioneMese, anomalieCategorie, piccoleSpese, costiFissiMensili, suggerimenti, spesaMediaMensile } from "../metriche";

const tx = (tipo, importo, date, macro = null, micro = null, voce = "") => ({ tipo, importo, date, mese: date.slice(0, 7), macro_categoria: macro, micro_categoria: micro, voce });
const OGGI = "2026-11-15";

// Tre mesi "tipo": 3000 entrate, 1500 casa, 600 svago, 300 altro
const storico = ["2026-08", "2026-09", "2026-10"].flatMap((m) => [
  tx("entrata", 3000, `${m}-01`, "Entrate", null, "Stipendio"),
  tx("uscita", 1500, `${m}-02`, "Casa", "Affitto"),
  tx("uscita", 600, `${m}-10`, "Svago", "Ristorante"),
  tx("uscita", 300, `${m}-20`, "Varie", "Varie"),
]);

describe("metriche di base", () => {
  it("mesi completi prima di oggi", () => {
    expect(mesiCompleti(OGGI, 3)).toEqual(["2026-08", "2026-09", "2026-10"]);
    expect(mesiCompleti("2027-01-05", 2)).toEqual(["2026-11", "2026-12"]);
  });
  it("tasso di risparmio sui mesi con dati (i mesi vuoti non contano)", () => {
    expect(tassoRisparmio(storico, OGGI).dodiciMesi).toBeCloseTo(0.2);
    expect(tassoRisparmio(storico, OGGI).mesiConsiderati).toBe(3);
  });
  it("classifica necessità e desideri, la sottocategoria vince", () => {
    expect(classificaSpesa(tx("uscita", 1, OGGI, "Casa", "Affitto"))).toBe("necessita");
    expect(classificaSpesa(tx("uscita", 1, OGGI, "Cibo", "Bar"))).toBe("desideri");
    expect(classificaSpesa(tx("uscita", 1, OGGI, "Varie", "Varie"))).toBe("altro");
  });
  it("regola 50/30/20 sulle entrate", () => {
    const r = regola503020(storico, OGGI);
    expect(r.necessita).toBeCloseTo(0.5);
    expect(r.desideri).toBeCloseTo(0.2);
    expect(r.altro).toBeCloseTo(0.1);
    expect(r.risparmio).toBeCloseTo(0.2);
  });
  it("fondo di emergenza in mesi", () => {
    expect(fondoEmergenza(7200, spesaMediaMensile(storico, OGGI).totale)).toBeCloseTo(3);
    expect(fondoEmergenza(1000, 0)).toBeNull();
  });
});

describe("proiezioni e anomalie", () => {
  const novembre = [...storico, tx("entrata", 3000, "2026-11-01", "Entrate"), tx("uscita", 1500, "2026-11-02", "Casa", "Affitto"), tx("uscita", 600, "2026-11-08", "Svago", "Ristorante")];
  it("proiezione lineare a fine mese e confronto con la media", () => {
    const p = proiezioneMese(novembre, OGGI);
    expect(p.spesoFinora).toBe(2100);
    expect(p.previsto).toBeCloseTo(4200); // 2100 in 15 giorni su 30
    expect(p.mediaUscite).toBeCloseTo(2400);
    expect(p.saldoPrevisto).toBeCloseTo(-1200);
  });
  it("anomalie: l'affitto pagato a inizio mese non lo è, lo svago raddoppiato sì", () => {
    expect(anomalieCategorie(novembre, OGGI)).toEqual([]);
    const conExtra = [...novembre, tx("uscita", 400, "2026-11-12", "Svago", "Ristorante")];
    const a = anomalieCategorie(conExtra, OGGI);
    expect(a.map((x) => x.categoria)).toEqual(["Svago"]);
    expect(a[0].atteso).toBeCloseTo(600);
  });
  it("piccole spese frequenti portate su un anno", () => {
    const caffe = Array.from({ length: 30 }, (_, i) => tx("uscita", 1.5, `2026-11-${String((i % 14) + 1).padStart(2, "0")}`, "Cibo", "Bar"));
    const p = piccoleSpese(caffe, OGGI);
    expect(p[0].nome).toBe("Bar");
    expect(p[0].allAnno).toBeCloseTo((45 / 90) * 365);
  });
  it("costi fissi: ricorrenti attive e scadenze ricorrenti contate una volta", () => {
    const f = costiFissiMensili(
      [{ nome: "Netflix", importo: 12, frequenza: "mensile", status: "active" }, { nome: "Assicurazione", importo: 600, frequenza: "annuale", status: "active" }, { nome: "Vecchio", importo: 99, frequenza: "mensile", status: "stopped" }],
      [{ titolo: "Luce", importo: 80, ricorrenza: "mensile", data_scadenza: "2026-11-20" }, { titolo: "Luce", importo: 70, ricorrenza: "mensile", data_scadenza: "2026-10-20" }]
    );
    expect(f.totale).toBeCloseTo(12 + 50 + 80);
  });
});

describe("suggerimenti", () => {
  it("mese in rosso viene prima di tutto", () => {
    const s = suggerimenti({ proiezione: { saldoPrevisto: -300, giorniRimanenti: 10 }, tasso: { dodiciMesi: 0.25 } });
    expect(s[0]).toMatchObject({ tono: "allarme", titolo: "Mese in rosso" });
  });
  it("senza segnali: tutto in ordine", () => {
    expect(suggerimenti({ tasso: { dodiciMesi: 0.25 }, fondo: 5 })[0].tono).toBe("ok");
  });
});

import { abitudiniSettimana, budgetARischio, categorieInCalo } from "../metriche";
describe("nuove metriche", () => {
  it("weekend vs feriali", () => {
    const sabato = tx("uscita", 100, "2026-11-14", "Svago"); // sabato
    const s = abitudiniSettimana([sabato], "2026-11-15", 7);
    expect(s.media[6]).toBe(100);
    expect(s.feriali).toBe(0);
  });
  it("budget a rischio sopra l'85%", () => {
    const b = budgetARischio({ Svago: { limit: 100 }, Casa: { limit: 1000 } }, [tx("uscita", 90, "2026-11-03", "Svago"), tx("uscita", 100, "2026-11-03", "Casa")], "2026-11-15");
    expect(b.map((x) => x.macro)).toEqual(["Svago"]);
  });
  it("categorie in calo solo da metà mese in poi", () => {
    expect(categorieInCalo(storico, "2026-11-10")).toEqual([]);
    const c = categorieInCalo(storico, "2026-11-25");
    expect(c.map((x) => x.categoria)).toContain("Casa");
  });
  it("i suggerimenti sono ordinati per urgenza e hanno un id", () => {
    const s = suggerimenti({ piccole: [{ nome: "Bar", volte: 10, media: 2, allAnno: 80, totale: 20 }], proiezione: { saldoPrevisto: -10, giorniRimanenti: 5 } });
    expect(s[0].tono).toBe("allarme");
    expect(s.every((x) => x.id)).toBe(true);
  });
});
