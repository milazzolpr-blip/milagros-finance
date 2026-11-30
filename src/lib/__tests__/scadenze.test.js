import { describe, it, expect } from "vitest";
import { previsioneScadenze, costoAnnuoScadenze, pagateNellAnno, ritmoRisparmio } from "../scadenze";

const oggi = "2026-11-30";

describe("previsioneScadenze", () => {
  it("proietta le mensili, mette le scadute nel mese corrente e ignora le pagate", () => {
    const s = [
      { id: "a", titolo: "Mutuo", importo: 500, data_scadenza: "2026-12-31", ricorrenza: "mensile", stato: "da_pagare" },
      { id: "b", titolo: "Bollo", importo: 200, data_scadenza: "2026-11-10", ricorrenza: "nessuna", stato: "da_pagare" },
      { id: "c", titolo: "RC auto", importo: 600, data_scadenza: "2027-03-15", ricorrenza: "annuale", stato: "da_pagare" },
      { id: "d", titolo: "Vecchia", importo: 99, data_scadenza: "2026-12-01", ricorrenza: "nessuna", stato: "pagato" },
    ];
    const p = previsioneScadenze(s, oggi, 6);
    expect(p.map((m) => m.mese)).toEqual(["2026-11", "2026-12", "2027-01", "2027-02", "2027-03", "2027-04"]);
    expect(p[0].totale).toBe(200);
    expect(p[0].voci[0].scaduta).toBe(true);
    expect(p[1].totale).toBe(500);
    expect(p[3].voci[0].data).toBe("2027-02-28"); // giorno 31 adattato a febbraio
    expect(p[3].voci[0].stimata).toBe(true);
    expect(p[4].totale).toBe(1100);
  });
});

describe("costoAnnuoScadenze e pagateNellAnno", () => {
  it("somma le serie ricorrenti e le pagate dell'anno", () => {
    const s = [
      { importo: 50, ricorrenza: "mensile", stato: "da_pagare", data_scadenza: "2026-12-05" },
      { importo: 300, ricorrenza: "annuale", stato: "da_pagare", data_scadenza: "2027-05-01" },
      { importo: 80, ricorrenza: "nessuna", stato: "da_pagare", data_scadenza: "2026-12-05" },
      { importo: 50, ricorrenza: "mensile", stato: "pagato", data_scadenza: "2026-11-05", data_pagamento: "2026-11-04" },
      { importo: 70, ricorrenza: "nessuna", stato: "pagato", data_scadenza: "2025-06-05", data_pagamento: "2025-06-05" },
    ];
    expect(costoAnnuoScadenze(s)).toBe(900);
    expect(pagateNellAnno(s, "2026")).toEqual({ numero: 1, totale: 50 });
  });
});

describe("ritmoRisparmio", () => {
  it("stima quando si arriva all'obiettivo al ritmo degli ultimi 3 mesi", () => {
    const mov = [
      { importo: 300, tipo: "deposito", date: "2026-09-15" },
      { importo: 300, tipo: "deposito", date: "2026-10-15" },
      { importo: 300, tipo: "deposito", date: "2026-11-15" },
      { importo: 1000, tipo: "deposito", date: "2026-01-15" }, // troppo vecchio
    ];
    const r = ritmoRisparmio(mov, 1900, 3100, oggi);
    expect(r.alMese).toBe(300);
    expect(r.mesi).toBe(4);
    expect(r.arrivo).toBe("2027-03");
  });
  it("niente stima se il ritmo è zero o l'obiettivo è raggiunto", () => {
    expect(ritmoRisparmio([], 100, 1000, oggi).arrivo).toBeNull();
    expect(ritmoRisparmio([], 1000, 500, oggi).arrivo).toBeNull();
  });
});
