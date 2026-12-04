import { describe, it, expect } from "vitest";
import { normalizzaEventoGoogle, pianificaSync, sembraTurno, contaModifiche } from "../googleSync";

const ME = "luca";
const ev = (id, extra = {}) => ({ id, titolo: "Dentista", data: "2026-12-02", ora: "17:00", oraFine: "18:00", luogo: null, tipo: "appuntamento", ...extra });

describe("normalizzaEventoGoogle", () => {
  it("evento con orario: data e ore locali, anche se Google risponde in UTC", () => {
    const n = normalizzaEventoGoogle({ id: "a", summary: " Turno ", start: { dateTime: "2026-11-27T23:30:00Z" }, end: { dateTime: "2026-11-28T06:00:00Z" } });
    expect(n).toMatchObject({ titolo: "Turno", data: "2026-11-28", ora: "00:30", oraFine: "07:00" });
  });
  it("tutto il giorno, annullati e senza titolo", () => {
    expect(normalizzaEventoGoogle({ id: "b", start: { date: "2026-12-24" } })).toMatchObject({ data: "2026-12-24", ora: null, titolo: "(Senza titolo)" });
    expect(normalizzaEventoGoogle({ id: "c", status: "cancelled", start: { date: "2026-12-24" } })).toBeNull();
  });
});

describe("sembraTurno", () => {
  it("riconosce le parole del turno e quelle scelte dall'utente, solo con inizio e fine", () => {
    expect(sembraTurno(ev("1", { titolo: "Turno mattina" }))).toBe(true);
    expect(sembraTurno(ev("1", { titolo: "IKEA" }), ["ikea"])).toBe(true);
    expect(sembraTurno(ev("1", { titolo: "Turno", oraFine: null }))).toBe(false);
    expect(sembraTurno(ev("1", { titolo: "Cena" }))).toBe(false);
  });
});

describe("pianificaSync", () => {
  it("nuovi, invariati e modificati", () => {
    const op = pianificaSync({
      eventiGoogle: [ev("nuovo"), ev("uguale"), ev("spostato", { ora: "18:00", oraFine: "19:00" })],
      esistentiEventi: [
        { id: 1, google_event_id: "uguale", titolo: "Dentista", data: "2026-12-02", ora_inizio: "17:00:00", ora_fine: "18:00:00", luogo: null, member_ids: [ME] },
        { id: 2, google_event_id: "spostato", titolo: "Dentista", data: "2026-12-02", ora_inizio: "17:00:00", ora_fine: "18:00:00", luogo: null, member_ids: [ME] },
      ],
      esistentiTurni: [], memberId: ME,
    });
    expect(op.nuoviEventi.map((e) => e.google_event_id)).toEqual(["nuovo"]);
    expect(op.nuoviEventi[0].ora_fine).toBe("18:00"); // l'ora di fine ora viene salvata
    expect(op.invariati).toBe(1);
    expect(op.aggiornaEventi).toEqual([expect.objectContaining({ id: 2, ora_inizio: "18:00" })]);
  });

  it("cancellati su Google: rimossi solo se importati dal calendario di questa persona", () => {
    const op = pianificaSync({
      eventiGoogle: [],
      esistentiEventi: [
        { id: 1, google_event_id: "via", titolo: "X", member_ids: [ME] },
        { id: 2, google_event_id: "altro", titolo: "Y", member_ids: ["giulia"] },
        { id: 3, google_event_id: null, titolo: "A mano", member_ids: [ME] },
      ],
      esistentiTurni: [
        { id: 10, google_event_id: "t-via", member_id: ME, ora_inizio: "08:00", ora_fine: "14:00" },
        { id: 11, google_event_id: "t-giulia", member_id: "giulia" },
      ],
      memberId: ME,
    });
    expect(op.elimina.map((x) => x.id)).toEqual([1, 10]);
  });

  it("cambio di tipo: niente doppione tra appuntamenti e turni", () => {
    const op = pianificaSync({
      eventiGoogle: [ev("g1", { tipo: "turno", titolo: "Turno" })],
      esistentiEventi: [{ id: 5, google_event_id: "g1", titolo: "Turno", member_ids: [ME] }],
      esistentiTurni: [], memberId: ME,
    });
    expect(op.elimina).toEqual([expect.objectContaining({ tabella: "eventi_generici", id: 5 })]);
    expect(op.nuoviTurni).toHaveLength(1);
  });

  it("turno uguale inserito a mano: collegato, non duplicato", () => {
    const op = pianificaSync({
      eventiGoogle: [ev("g2", { tipo: "turno", data: "2026-12-03", ora: "08:00", oraFine: "14:00" })],
      esistentiEventi: [],
      esistentiTurni: [{ id: 20, google_event_id: null, member_id: ME, data: "2026-12-03", ora_inizio: "08:00:00", ora_fine: "14:00:00" }],
      memberId: ME,
    });
    expect(op.nuoviTurni).toHaveLength(0);
    expect(op.aggiornaTurni).toEqual([expect.objectContaining({ id: 20, google_event_id: "g2", collegato: true })]);
    expect(contaModifiche(op)).toBe(1);
  });

  it("turni assegnati alla persona scelta", () => {
    const op = pianificaSync({ eventiGoogle: [ev("g3", { tipo: "turno" })], esistentiEventi: [], esistentiTurni: [], memberId: "giulia" });
    expect(op.nuoviTurni[0].member_id).toBe("giulia");
  });
});

import { filtraEventiGoogle } from "../googleSync";
describe("filtraEventiGoogle", () => {
  const ev = [
    { id: "1", titolo: "Psicoterapia 9:30", privato: false },
    { id: "2", titolo: "Cena dai nonni", privato: true },
    { id: "3", titolo: "Turno mattina", privato: false },
    { id: "3", titolo: "Turno mattina", privato: false },
    { id: "4", titolo: "Dentista", privato: false },
  ];
  it("toglie esclusi, parole, privati e doppioni", () => {
    const r = filtraEventiGoogle(ev, { esclusi: new Set(["4"]), paroleEscluse: ["psico"], escludiPrivati: true });
    expect(r.map((e) => e.id)).toEqual(["3"]);
  });
  it("senza filtri toglie solo i doppioni", () => {
    expect(filtraEventiGoogle(ev).map((e) => e.id)).toEqual(["1", "2", "3", "4"]);
  });
});
