import { describe, it, expect } from "vitest";
import { abitudiniVoci, scorciatoie, interpretaDettatura, categoriaPerParole } from "../inserimentoRapido";

const membri = [{ id: "l", display_name: "Luca" }, { id: "g", display_name: "Giulia" }];

describe("interpretaDettatura", () => {
  it("capisce importo, voce e persona", () => {
    expect(interpretaDettatura("12 euro e 50 supermercato Luca", membri)).toMatchObject({ importo: 12.5, voce: "Supermercato", personaId: "l", tipo: "uscita" });
    expect(interpretaDettatura("ho speso 3,20 € al bar", membri)).toMatchObject({ importo: 3.2, voce: "Bar", personaId: null });
    expect(interpretaDettatura("Giulia farmacia 8 euro e 5", membri)).toMatchObject({ importo: 8.05, voce: "Farmacia", personaId: "g" });
  });
  it("riconosce le entrate e ieri", () => {
    const r = interpretaDettatura("stipendio 1500 Luca ieri", membri, "2026-12-01");
    expect(r).toMatchObject({ tipo: "entrata", importo: 1500, voce: "Stipendio", data: "2026-11-30" });
  });
  it("senza numero lascia l'importo vuoto", () => {
    expect(interpretaDettatura("benzina", membri).importo).toBeNull();
  });
});

describe("abitudiniVoci e scorciatoie", () => {
  const tx = [
    { voce: "Bar", importo: 1.5, tipo: "uscita", macro_categoria: "Cibo", micro_categoria: "Bar", member_id: "l", date: "2026-11-30" },
    { voce: "bar", importo: 1.2, tipo: "uscita", macro_categoria: "Cibo", micro_categoria: "Bar", member_id: "l", date: "2026-11-29" },
    { voce: "Bar", importo: 1.5, tipo: "uscita", macro_categoria: "Cibo", date: "2026-11-28" },
    { voce: "Affitto", importo: 800, tipo: "uscita", macro_categoria: "Casa", date: "2026-11-01" },
  ];
  it("calcola importo tipico, ultimo uso e frequenza", () => {
    const a = abitudiniVoci(tx);
    const bar = a.find((x) => x.voce === "Bar");
    expect(bar).toMatchObject({ volte: 3, importoTipico: 1.5, macro: "Cibo", micro: "Bar", memberId: "l", ultima: "2026-11-30" });
  });
  it("propone solo voci ricorrenti e recenti", () => {
    expect(scorciatoie(abitudiniVoci(tx), "2026-12-01").map((x) => x.voce)).toEqual(["Bar"]);
  });
});

describe("categoriaPerParole", () => {
  const abitudini = [
    { voce: "Farmacia", macro: "Salute", micro: "Farmaci", volte: 12, modalita: "Bancomat" },
    { voce: "Farmacia Rossi", macro: "Salute", micro: "Farmaci", volte: 2 },
    { voce: "Esselunga", macro: "Cibo", micro: "Supermercato", volte: 30 },
    { voce: "Benzina Kadjar", macro: "Macchine", micro: "Benzina", volte: 20 },
    { voce: "Benzina Panda", macro: "Macchine", micro: "Benzina Panda", volte: 19 },
  ];
  it("propone la categoria delle voci con parole in comune", () => {
    expect(categoriaPerParole("Farmacia comunale", abitudini)).toMatchObject({ macro: "Salute", micro: "Farmaci", voce: "Farmacia" });
    expect(categoriaPerParole("Esselunga viale Monza", abitudini)).toMatchObject({ micro: "Supermercato" });
  });
  it("tace se non c'è un vincitore chiaro o nessuna parola in comune", () => {
    expect(categoriaPerParole("Benzina", abitudini)).toBeNull();
    expect(categoriaPerParole("Cinema", abitudini)).toBeNull();
    expect(categoriaPerParole("Bar", abitudini)).toBeNull();
  });
});
