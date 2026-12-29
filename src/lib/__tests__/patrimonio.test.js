import { describe, it, expect } from "vitest";
import { mesiPesanti } from "../mesiPesanti";
import { valoreVoce, patrimonioAl, curvaPatrimonio, leggiImporto } from "../patrimonio";
import { addMonthsToMonth } from "../date";

const u = (date, importo, macro_categoria = "Casa") => ({ date, importo, tipo: "uscita", macro_categoria });
// Due anni a 1000 € al mese da gennaio 2025, con dicembre a 1600 (regali) e agosto 2025 a 1900.
const storia = Array.from({ length: 24 }, (_, i) => addMonthsToMonth("2025-01", i)).flatMap((m) => [
  u(`${m}-01`, 1000),
  ...(m.endsWith("-12") ? [u(`${m}-20`, 600, "Regali")] : []),
  ...(m === "2025-08" ? [u(`${m}-10`, 900, "Viaggi")] : []),
]);

describe("mesiPesanti", () => {
  it("trova i mesi sopra il normale, la causa e quanto accantonare", () => {
    const r = mesiPesanti(storia, "2027-01-10");
    expect(r.normale).toBe(1087.5); // (1000*10 + 1600 + 1450) / 12
    expect(r.pesanti.map((m) => m.nome)).toEqual(["Agosto", "Dicembre"]);
    expect(r.pesanti[1].cause[0]).toEqual({ categoria: "Regali", inPiu: 550 });
    expect(r.alMese).toBe(72.92); // (362,5 + 512,5) / 12
    expect(r.prossimo).toMatchObject({ quando: "2027-08", traMesi: 7 });
  });
  it("distingue l'abitudine dal caso singolo", () => {
    const r = mesiPesanti(storia, "2027-01-10");
    expect(r.mesi[11].costante).toBe(true);
    expect(r.mesi[7].costante).toBe(false);
  });
  it("il mese in corso non conta e senza un anno intero non dice nulla", () => {
    expect(mesiPesanti(storia, "2025-12-28")).toBeNull();
    expect(mesiPesanti([], "2026-01-01")).toBeNull();
    const conCorrente = mesiPesanti([...storia, u("2027-01-05", 9000)], "2027-01-10");
    expect(conCorrente.normale).toBe(1087.5);
  });
  it("un primo mese registrato a metà non abbassa la media", () => {
    const r = mesiPesanti([u("2024-12-20", 50), ...storia], "2027-01-10");
    expect(r.mesi[11].media).toBe(1600);
  });
});

describe("patrimonio", () => {
  const mutuo = { id: "m", tipo: "debito", variazione_mensile: -400 };
  const auto = { id: "a", tipo: "bene", dal: "2026-06-15" };
  const valori = [{ voce_id: "m", data: "2026-06-30", valore: 100000 }, { voce_id: "a", data: "2026-06-15", valore: 9000 }, { voce_id: "a", data: "2026-12-01", valore: 8000 }];

  it("il debito cala da solo, anche guardando indietro, e mai sotto zero", () => {
    expect(valoreVoce(mutuo, valori, "2026-08-31")).toBe(99200);
    expect(valoreVoce(mutuo, valori, "2026-07-29")).toBe(100000);
    expect(valoreVoce(mutuo, valori, "2026-04-30")).toBe(100800);
    expect(valoreVoce(mutuo, [{ voce_id: "m", data: "2026-06-30", valore: 500 }], "2026-12-31")).toBe(0);
  });
  it("un bene vale zero prima di averlo e poi segue l'ultimo valore", () => {
    expect(valoreVoce(auto, valori, "2026-05-31")).toBe(0);
    expect(valoreVoce(auto, valori, "2026-11-30")).toBe(9000);
    expect(valoreVoce(auto, valori, "2026-12-05")).toBe(8000);
  });
  it("somma saldo e beni, toglie i debiti; la curva finisce oggi", () => {
    const tx = [{ tipo: "entrata", date: "2026-10-02", importo: 2000 }, u("2026-11-03", 500), u("2027-02-01", 99)];
    const dati = { tx, voci: [mutuo, auto], valori };
    expect(patrimonioAl("2026-12-05", dati)).toMatchObject({ saldo: 1500, beni: 8000, debiti: 98000, netto: -88500 });
    const c = curvaPatrimonio("2026-12-05", dati);
    expect(c.map((p) => p.data)).toEqual(["2026-10-31", "2026-11-30", "2026-12-05"]);
  });
  it("legge gli importi scritti all'italiana", () => {
    expect(["12.500,50", "12500.5", "12.500", "0", "abc", ""].map(leggiImporto)).toEqual([12500.5, 12500.5, 12500, 0, NaN, NaN]);
  });
});
