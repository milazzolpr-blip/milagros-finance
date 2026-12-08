import { describe, it, expect } from "vitest";
import { trovaTotale, trovaData, trovaNegozio, interpretaScontrino } from "../scontrino";

const esselunga = `ESSELUNGA S.p.A.
Via Giambellino 12 Milano
P.IVA 01255720169
DOCUMENTO COMMERCIALE
LATTE INTERO        1,39
PANE                2,10
SUBTOTALE           3,49
SCONTO              0,30
TOTALE COMPLESSIVO  3,19
PAGAMENTO ELETTRONICO 3,19
RESTO               0,00
05/12/2026 18:42`;

describe("lettura scontrino", () => {
  it("trova totale, data e negozio", () => {
    expect(interpretaScontrino(esselunga, "2026-12-08")).toEqual({ importo: 3.19, data: "2026-12-05", negozio: "Esselunga" });
  });
  it("totale semplice, migliaia e punto decimale", () => {
    expect(trovaTotale("BAR CENTRALE\nCAFFE 1,20\nTOTALE EURO 1,20")).toBe(1.2);
    expect(trovaTotale("TOTALE 1.234,50")).toBe(1234.5);
    expect(trovaTotale("TOTAL 23.40")).toBe(23.4);
  });
  it("senza la parola totale prende l'importo più alto", () => {
    expect(trovaTotale("ARTICOLO 4,50\nARTICOLO 12,00")).toBe(12);
    expect(trovaTotale("niente numeri")).toBeNull();
  });
  it("date: formati diversi, scarta quelle impossibili o future", () => {
    expect(trovaData("data 3-1-26")).toBe("2026-01-03");
    expect(trovaData("31.12.2025")).toBe("2025-12-31");
    expect(trovaData("45/13/2026")).toBeNull();
    expect(trovaData("01/01/2030", "2026-12-08")).toBeNull();
  });
  it("negozio: salta indirizzi e partita IVA", () => {
    expect(trovaNegozio("Via Roma 1\nP.IVA 123\nFarmacia Comunale 3\nTOTALE 5,00")).toBe("Farmacia Comunale 3");
    expect(trovaNegozio("12345\n---")).toBeNull();
  });
});
