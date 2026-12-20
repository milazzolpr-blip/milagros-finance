import { describe, it, expect } from "vitest";
import { trovaConflitti } from "../conflitti";
import { calcolaSaldi, passaggiPerPareggiare, normalizzaQuote } from "../contiTraVoi";

const membri = [{ id: "a", display_name: "Anna" }, { id: "b", display_name: "Bruno" }];
const sett = { da: "2026-12-21", a: "2026-12-27", membri };

describe("trovaConflitti", () => {
  it("segnala un'attività senza chi accompagna e suggerisce chi è libero", () => {
    const attivita = [{ id: "x", titolo: "Nuoto", data: "2026-12-22", ora: "17:00:00", chi_accompagna_ids: [], chi_riprende_ids: ["b"], entita_familiari: { nome: "Leo" } }];
    const turni = [{ id: "t", member_id: "a", data: "2026-12-22", ora_inizio: "14:00", ora_fine: "20:00", modalita: "sede" }];
    const c = trovaConflitti({ ...sett, attivita, turni });
    expect(c).toHaveLength(1);
    expect(c[0]).toMatchObject({ gravita: "alta", testo: "Nessuno accompagna", titolo: "Nuoto (Leo)" });
    expect(c[0].suggerimento).toBe("Bruno è libero: potrebbe accompagnare");
  });
  it("chi accompagna è di turno; lo smart working e le ferie non contano", () => {
    const attivita = [{ id: "x", titolo: "Visita", data: "2026-12-23", ora: "10:00", chi_accompagna_ids: ["a"], chi_riprende_ids: ["a"] }];
    const turni = [{ id: "t", member_id: "a", data: "2026-12-23", ora_inizio: "08:00", ora_fine: "14:00", modalita: "sede" }];
    const c = trovaConflitti({ ...sett, attivita, turni });
    expect(c.map((x) => x.testo)).toEqual(["Anna dovrebbe accompagnare ma ha turno 08:00–14:00", "Anna dovrebbe riprendere verso le 11:30 ma ha turno 08:00–14:00"]);
    expect(trovaConflitti({ ...sett, attivita, turni: [{ ...turni[0], modalita: "smart" }] })).toHaveLength(0);
  });
  it("turno di notte che passa la mezzanotte occupa la sera", () => {
    const attivita = [{ id: "x", titolo: "Calcio", data: "2026-12-24", ora: "21:00", chi_accompagna_ids: ["a"], chi_riprende_ids: ["b"] }];
    const turni = [{ id: "t", member_id: "a", data: "2026-12-24", ora_inizio: "20:00", ora_fine: "08:00", modalita: "sede" }];
    expect(trovaConflitti({ ...sett, attivita, turni })[0].testo).toMatch(/Anna dovrebbe accompagnare/);
  });
  it("stessa persona in due eventi sovrapposti, una sola segnalazione", () => {
    const eventi = [
      { id: "e1", titolo: "Dentista", data: "2026-12-22", ora_inizio: "16:00", ora_fine: "17:00", member_ids: ["a"] },
      { id: "e2", titolo: "Riunione", data: "2026-12-22", ora_inizio: "16:30", ora_fine: null, member_ids: ["a"] },
      { id: "e3", titolo: "Fuori settimana", data: "2027-01-10", ora_inizio: "16:30", member_ids: ["a"] },
    ];
    const c = trovaConflitti({ ...sett, eventi });
    expect(c).toHaveLength(1);
    expect(c[0].testo).toBe("Anna ha anche Riunione alla stessa ora");
  });
});

describe("conti tra voi", () => {
  const tx = [
    { tipo: "uscita", member_id: "a", date: "2026-12-01", importo: 100 },
    { tipo: "uscita", member_id: "b", date: "2026-12-02", importo: 40 },
    { tipo: "uscita", member_id: "a", date: "2026-12-03", importo: 30, personale: true },
    { tipo: "uscita", member_id: "b", date: "2026-11-01", importo: 500 },
    { tipo: "entrata", member_id: "b", date: "2026-12-04", importo: 1000 },
  ];
  it("in parti uguali, dalla data scelta, senza le spese personali", () => {
    const { righe, totale } = calcolaSaldi({ tx, membri, da: "2026-12-01" });
    expect(totale).toBe(140);
    expect(righe.map((r) => r.saldo)).toEqual([30, -30]);
    expect(passaggiPerPareggiare(righe)).toEqual([{ da: "b", a: "a", importo: 30 }]);
  });
  it("con quote diverse e un pareggio già fatto", () => {
    const pareggi = [{ da_member_id: "b", a_member_id: "a", importo: 20, data: "2026-12-05" }];
    const { righe } = calcolaSaldi({ tx, membri, pareggi, quote: { a: 60, b: 40 }, da: "2026-12-01" });
    // Senza pareggio sarebbe +16 / −16: Bruno ha dato 20, quindi ora è Anna a dovergli 4.
    expect(righe.map((r) => r.saldo)).toEqual([-4, 4]);
  });
  it("quote assenti = parti uguali; tre persone, due passaggi", () => {
    const tre = [...membri, { id: "c", display_name: "Carla" }];
    expect(normalizzaQuote(tre, {}).c).toBeCloseTo(1 / 3);
    const righe = [{ id: "a", saldo: 60 }, { id: "b", saldo: -20 }, { id: "c", saldo: -40 }];
    expect(passaggiPerPareggiare(righe)).toEqual([{ da: "c", a: "a", importo: 40 }, { da: "b", a: "a", importo: 20 }]);
  });
});
