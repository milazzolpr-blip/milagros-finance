import { describe, it, expect } from "vitest";
import { leggiCsv, trovaIntestazione, indovinaColonne, leggiImporto, leggiData, interpretaRighe, segnaDoppioni } from "../importaFile";

describe("leggiCsv", () => {
  it("indovina il separatore e rispetta le virgolette", () => {
    expect(leggiCsv('Data;Descrizione;Importo\n01/12/2026;"Bar; centro";-1,20\n')).toEqual([["Data", "Descrizione", "Importo"], ["01/12/2026", "Bar; centro", "-1,20"]]);
    expect(leggiCsv("﻿Date,Description,Amount\r\n2026-12-01,Coffee,-1.20\r\n")[1]).toEqual(["2026-12-01", "Coffee", "-1.20"]);
  });
});

describe("importi e date", () => {
  it("importi all'italiana e all'inglese", () => {
    expect(leggiImporto("1.234,56")).toBe(1234.56);
    expect(leggiImporto("-12,50")).toBe(-12.5);
    expect(leggiImporto("12.50")).toBe(12.5);
    expect(leggiImporto("1,234.56")).toBe(1234.56);
    expect(leggiImporto("(12,50)")).toBe(-12.5);
    expect(leggiImporto("€ 3,20")).toBe(3.2);
    expect(leggiImporto("1.500")).toBe(1500);
    expect(leggiImporto(42)).toBe(42);
    expect(leggiImporto("")).toBeNull();
  });
  it("date in più formati", () => {
    expect(leggiData("31/12/2025")).toBe("2025-12-31");
    expect(leggiData("3-1-26")).toBe("2026-01-03");
    expect(leggiData("2026-02-28")).toBe("2026-02-28");
    expect(leggiData(46022)).toBe("2025-12-31"); // numero di serie di Excel
    expect(leggiData("ciao")).toBeNull();
  });
});

describe("estratto conto con entrate e uscite separate", () => {
  const righe = [
    ["Banca Esempio - Estratto conto"],
    [""],
    ["Data contabile", "Data valuta", "Descrizione operazione", "Uscite", "Entrate"],
    ["01/12/2026", "01/12/2026", "PAGAMENTO POS - ESSELUNGA MILANO", "45,30", ""],
    ["02/12/2026", "02/12/2026", "BONIFICO A VOSTRO FAVORE Stipendio", "", "1.800,00"],
    ["Saldo finale", "", "", "", ""],
  ];
  it("trova intestazione e colonne", () => {
    const i = trovaIntestazione(righe);
    expect(i).toBe(2);
    expect(indovinaColonne(righe[i])).toMatchObject({ data: 0, descrizione: 2, importo: -1, uscita: 3, entrata: 4 });
  });
  it("interpreta i movimenti e scarta le righe senza importo", () => {
    const { movimenti, scartate } = interpretaRighe(righe.slice(3), indovinaColonne(righe[2]));
    expect(movimenti).toEqual([
      { date: "2026-12-01", tipo: "uscita", importo: 45.3, voce: "ESSELUNGA MILANO", categoria: "" },
      { date: "2026-12-02", tipo: "entrata", importo: 1800, voce: "Stipendio", categoria: "" },
    ]);
    expect(scartate).toBe(1);
  });
});

describe("colonna unica con segno e doppioni", () => {
  it("usa il segno dell'importo e salta quanto già registrato", () => {
    const righe = [["Data", "Descrizione", "Importo", "Categoria"], ["2026-12-01", "Bar", "-1,20", "Svago"], ["2026-12-01", "Bar", "-1,20", "Svago"], ["2026-12-03", "Rimborso", "30", ""]];
    const col = indovinaColonne(righe[0]);
    const { movimenti } = interpretaRighe(righe.slice(1), col);
    expect(movimenti[0]).toMatchObject({ tipo: "uscita", importo: 1.2, categoria: "Svago" });
    const segnati = segnaDoppioni(movimenti, [{ date: "2026-12-01", tipo: "uscita", importo: 1.2 }]);
    expect(segnati.map((m) => m.doppione)).toEqual([true, false, false]);
  });
});
