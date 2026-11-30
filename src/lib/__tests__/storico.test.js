import { describe, it, expect } from "vitest";
import { perAnno, annoSuAnno, tendenzeCategorie, vociFrequenti, record, saldoProgressivo } from "../storico";

const tx = (tipo, importo, date, macro = null, voce = "") => ({ tipo, importo, date, mese: date.slice(0, 7), macro_categoria: macro, voce });
const dati = [
  tx("entrata", 2000, "2025-01-01"), tx("uscita", 1500, "2025-01-10", "Casa", "Affitto"), tx("uscita", 100, "2025-02-03", "Svago", "Bar"),
  tx("entrata", 2000, "2026-01-01"), tx("uscita", 1600, "2026-01-10", "Casa", "Affitto"), tx("uscita", 300, "2026-02-03", "Svago", "Bar"),
  tx("uscita", 5, "2026-02-04", "Svago", "bar"), tx("uscita", 5, "2026-02-05", "Svago", "Bar "),
];

describe("storico", () => {
  it("per anno: saldo, tasso, mese migliore e peggiore", () => {
    const [y26, y25] = perAnno(dati);
    expect(y26.anno).toBe("2026");
    expect(y26.saldo).toBe(2000 - 1910);
    expect(y25.migliore.mese).toBe("2025-01");
    expect(y25.peggiore.mese).toBe("2025-02");
  });
  it("anno su anno allo stesso giorno", () => {
    const a = annoSuAnno(dati, "2026-02-28");
    expect(a.uscite).toBe(1910);
    expect(a.uscitePrima).toBe(1600);
    expect(a.categorie[0]).toMatchObject({ categoria: "Svago", delta: 210 });
  });
  it("tendenze categorie sui mesi dati", () => {
    const t = tendenzeCategorie(dati, ["2026-01", "2026-02"]);
    expect(t[0]).toMatchObject({ categoria: "Casa", serie: [1600, 0] });
  });
  it("voci frequenti: maiuscole e spazi non contano", () => {
    expect(vociFrequenti(dati)[0]).toMatchObject({ voce: "Bar", volte: 4 });
  });
  it("record e saldo progressivo", () => {
    const r = record(dati);
    expect(r.spesaPiuGrande.importo).toBe(1600);
    expect(r.giornoPiuCaro.date).toBe("2026-01-10");
    const s = saldoProgressivo(dati);
    expect(s[s.length - 1].cumulativo).toBe(4000 - 3510);
  });
});
