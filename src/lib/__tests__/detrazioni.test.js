import { describe, it, expect } from "vitest";
import { riconosciDetraibile, avvisoTracciabilita, riepilogoDetrazioni, possibiliDimenticanze, csvDetrazioni } from "../detrazioni";

const u = (o) => ({ tipo: "uscita", ...o });

describe("riconosciDetraibile", () => {
  it("riconosce le categorie della casa", () => {
    expect(riconosciDetraibile(u({ micro_categoria: "Luca - Farmaci" }))).toBe("sanitaria");
    expect(riconosciDetraibile(u({ micro_categoria: "Noah - Visite Mediche" }))).toBe("sanitaria");
    expect(riconosciDetraibile(u({ micro_categoria: "Giulia - Analisi & Esami" }))).toBe("sanitaria");
    expect(riconosciDetraibile(u({ micro_categoria: "Cani - Farmaci" }))).toBe("veterinaria");
    expect(riconosciDetraibile(u({ micro_categoria: "Cani - Veterinario" }))).toBe("veterinaria");
    expect(riconosciDetraibile(u({ micro_categoria: "Noah - Scuola - Mensa" }))).toBe("istruzione");
    expect(riconosciDetraibile(u({ voce: "Retta asilo nido" }))).toBe("asilo_nido");
    expect(riconosciDetraibile(u({ voce: "Mensile calcio novembre", micro_categoria: "Noah - Scuola - Attività & Altro" }))).toBe("sport_ragazzi");
    expect(riconosciDetraibile(u({ voce: "Gita al museo", micro_categoria: "Noah - Scuola - Attività & Altro" }))).toBe("istruzione");
  });
  it("ignora il resto e le entrate", () => {
    expect(riconosciDetraibile(u({ micro_categoria: "Luca - Bar" }))).toBeNull();
    expect(riconosciDetraibile(u({ voce: "Materiale scuola", micro_categoria: "Noah - Scuola - Attività & Altro" }))).toBeNull();
    expect(riconosciDetraibile(u({ voce: "Colla Stick", micro_categoria: "Noah - Scuola - Attività & Altro" }))).toBeNull();
    expect(riconosciDetraibile(u({ micro_categoria: "Luca - Palestra" }))).toBeNull();
    expect(riconosciDetraibile({ tipo: "entrata", voce: "Rimborso farmacia" })).toBeNull();
  });
});

describe("avvisoTracciabilita", () => {
  it("avvisa per le visite in contanti, non per i farmaci", () => {
    expect(avvisoTracciabilita({ detraibile: "sanitaria", modalita: "Contanti", micro_categoria: "Luca - Visite Mediche" })).toContain("tracciabile");
    expect(avvisoTracciabilita({ detraibile: "sanitaria", modalita: "Contanti", micro_categoria: "Luca - Farmaci" })).toBeNull();
    expect(avvisoTracciabilita({ detraibile: "sanitaria", modalita: "Bancomat" })).toBeNull();
  });
});

describe("riepilogoDetrazioni", () => {
  const tx = [
    u({ date: "2026-03-01", importo: 300, detraibile: "sanitaria" }),
    u({ date: "2026-05-01", importo: 129.11, detraibile: "sanitaria" }),
    u({ date: "2026-06-01", importo: 700, detraibile: "veterinaria" }),
    u({ date: "2026-09-01", importo: 1000, detraibile: "istruzione" }),
    u({ date: "2026-10-01", importo: 50, detraibile: "altro" }),
    u({ date: "2025-03-01", importo: 999, detraibile: "sanitaria" }),
    u({ date: "2026-03-02", importo: 40 }),
  ];
  it("applica franchigie, tetti e il 19%", () => {
    const r = riepilogoDetrazioni(tx, 2026);
    const per = Object.fromEntries(r.perTipo.map((x) => [x.key, x]));
    expect(per.sanitaria.totale).toBe(429.11);
    expect(per.sanitaria.stima).toBeCloseTo(57, 2); // (429,11 − 129,11) × 19%
    expect(per.veterinaria.stima).toBeCloseTo((550 - 129.11) * 0.19, 2);
    expect(per.istruzione.stima).toBe(152); // 800 × 19%
    expect(per.altro.stima).toBe(0);
    expect(r.numero).toBe(5);
    expect(r.totale).toBe(2179.11);
  });
  it("trova le spese forse dimenticate", () => {
    const d = possibiliDimenticanze([...tx, u({ date: "2026-04-01", importo: 12, micro_categoria: "Noah - Farmaci" })], 2026);
    expect(d).toHaveLength(1);
    expect(d[0].suggerito).toBe("sanitaria");
  });
  it("prepara il CSV per il CAF", () => {
    const csv = csvDetrazioni(riepilogoDetrazioni([u({ date: "2026-03-01", importo: 12.5, detraibile: "sanitaria", voce: "Farmacia; centro" })], 2026), 2026);
    expect(csv.split("\n")[1]).toBe('2026;Spese sanitarie;2026-03-01;"Farmacia; centro";;;12,50');
  });
});
