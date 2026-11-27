import { describe, it, expect, vi } from "vitest";
vi.mock("../supabase", () => ({ supabase: {} }));
import { dueOccurrences } from "../generateRecurring";

const base = {
  status: "active", frequenza: "mensile", giorno: 5,
  data_inizio: "2026-01-01", data_fine: null,
  num_occorrenze: null, occorrenze_generate: 0, last_generated_date: null,
};

describe("dueOccurrences – mensile", () => {
  it("recupera tutti i mesi saltati, non solo quello corrente", () => {
    const r = { ...base, last_generated_date: "2026-01-05", occorrenze_generate: 1 };
    expect(dueOccurrences(r, "2026-04-10")).toEqual(["2026-02-05", "2026-03-05", "2026-04-05"]);
  });
  it("non genera il mese corrente prima del giorno previsto", () => {
    const r = { ...base, last_generated_date: "2026-03-05" };
    expect(dueOccurrences(r, "2026-04-04")).toEqual([]);
    expect(dueOccurrences(r, "2026-04-05")).toEqual(["2026-04-05"]);
  });
  it("prima generazione: parte da data_inizio", () => {
    const r = { ...base, data_inizio: "2026-02-10" };
    expect(dueOccurrences(r, "2026-04-06")).toEqual(["2026-03-05", "2026-04-05"]);
  });
  it("giorno 31 a febbraio diventa il 28", () => {
    const r = { ...base, giorno: 31, last_generated_date: "2026-01-31" };
    expect(dueOccurrences(r, "2026-03-01")).toEqual(["2026-02-28"]);
  });
  it("chiamarla due volte di fila non rigenera nulla una volta aggiornato last_generated_date", () => {
    const r = { ...base, last_generated_date: "2026-01-05" };
    const prima = dueOccurrences(r, "2026-03-10");
    const dopo = dueOccurrences({ ...r, last_generated_date: prima.at(-1) }, "2026-03-10");
    expect(prima).toEqual(["2026-02-05", "2026-03-05"]);
    expect(dopo).toEqual([]);
  });
  it("rispetta data_fine", () => {
    const r = { ...base, data_fine: "2026-03-01", last_generated_date: "2026-01-05" };
    expect(dueOccurrences(r, "2026-06-10")).toEqual(["2026-02-05"]);
  });
  it("rispetta num_occorrenze", () => {
    const r = { ...base, num_occorrenze: 3, occorrenze_generate: 2, last_generated_date: "2026-02-05" };
    expect(dueOccurrences(r, "2026-06-10")).toEqual(["2026-03-05"]);
  });
  it("ricorrenze in pausa o ferme non generano", () => {
    expect(dueOccurrences({ ...base, status: "paused" }, "2026-06-10")).toEqual([]);
  });
  it("compatibile col vecchio last_generated_date (= giorno di apertura, non di scadenza)", () => {
    const r = { ...base, last_generated_date: "2026-03-20" }; // vecchio codice salvava "oggi"
    expect(dueOccurrences(r, "2026-04-10")).toEqual(["2026-04-05"]);
  });
});

describe("dueOccurrences – annuale e settimanale", () => {
  it("annuale: una volta l'anno nel mese di data_inizio", () => {
    const r = { ...base, frequenza: "annuale", giorno: 15, data_inizio: "2025-03-01" };
    expect(dueOccurrences(r, "2027-03-14")).toEqual(["2025-03-15", "2026-03-15"]);
  });
  it("settimanale: ogni 7 giorni da data_inizio, anche col cambio ora", () => {
    const r = { ...base, frequenza: "settimanale", data_inizio: "2026-03-16" };
    expect(dueOccurrences(r, "2026-04-06")).toEqual(["2026-03-16", "2026-03-23", "2026-03-30", "2026-04-06"]);
  });
  it("settimanale: riprende dopo l'ultima generata", () => {
    const r = { ...base, frequenza: "settimanale", data_inizio: "2026-03-16", last_generated_date: "2026-03-23" };
    expect(dueOccurrences(r, "2026-04-06")).toEqual(["2026-03-30", "2026-04-06"]);
  });
});
