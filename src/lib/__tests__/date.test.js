import { describe, it, expect } from "vitest";
import { todayLocal, currentMonthLocal, addDaysISO, addMonthsToMonth, clampedDate, dateRange, toISODate } from "../date";

// I test girano con TZ=Europe/Rome (vedi script "test" in package.json).

describe("todayLocal", () => {
  it("dopo mezzanotte in Italia è già il giorno nuovo (toISOString direbbe ieri)", () => {
    const mezzanotteEMezza = new Date(2026, 10, 28, 0, 30); // 28 nov 00:30 ora italiana
    expect(mezzanotteEMezza.toISOString().slice(0, 10)).toBe("2026-11-27"); // il vecchio bug
    expect(todayLocal(mezzanotteEMezza)).toBe("2026-11-28");
  });
  it("vale anche in ora legale (UTC+2)", () => {
    expect(todayLocal(new Date(2026, 6, 1, 1, 30))).toBe("2026-07-01");
  });
  it("il mese corrente cambia a mezzanotte locale", () => {
    expect(currentMonthLocal(new Date(2026, 11, 1, 0, 15))).toBe("2026-12");
  });
});

describe("addDaysISO", () => {
  it("attraversa fine mese e fine anno", () => {
    expect(addDaysISO("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDaysISO("2026-03-01", -1)).toBe("2026-02-28");
  });
  it("non perde giorni col cambio ora (29 marzo e 25 ottobre 2026)", () => {
    expect(addDaysISO("2026-03-28", 1)).toBe("2026-03-29");
    expect(addDaysISO("2026-03-29", 1)).toBe("2026-03-30");
    expect(addDaysISO("2026-10-25", 1)).toBe("2026-10-26");
  });
});

describe("addMonthsToMonth", () => {
  it("gestisce i cambi d'anno in entrambe le direzioni", () => {
    expect(addMonthsToMonth("2026-01", -1)).toBe("2025-12");
    expect(addMonthsToMonth("2026-12", 1)).toBe("2027-01");
    expect(addMonthsToMonth("2026-03", 14)).toBe("2027-05");
  });
});

describe("clampedDate", () => {
  it("il 31 diventa l'ultimo giorno del mese", () => {
    expect(clampedDate(2026, 2, 31)).toBe("2026-02-28");
    expect(clampedDate(2028, 2, 31)).toBe("2028-02-29");
    expect(clampedDate(2026, 4, 31)).toBe("2026-04-30");
  });
});

describe("dateRange", () => {
  it("include estremi e non slitta di un giorno (bug turni del 30/10)", () => {
    expect(dateRange("2026-10-24", "2026-10-27")).toEqual(["2026-10-24", "2026-10-25", "2026-10-26", "2026-10-27"]);
  });
  it("toISODate usa la data locale", () => {
    expect(toISODate(new Date(2026, 9, 28, 0, 0))).toBe("2026-10-28");
  });
});

import { dataBreve } from "../date";
describe("dataBreve", () => {
  it("oggi, ieri, domani e date normali", () => {
    expect(dataBreve("2026-11-28", "2026-11-28")).toBe("Oggi");
    expect(dataBreve("2026-11-27", "2026-11-28")).toBe("Ieri");
    expect(dataBreve("2026-11-29", "2026-11-28")).toBe("Domani");
    expect(dataBreve("2026-11-03", "2026-11-28")).toBe("3 nov");
    expect(dataBreve("2025-12-31", "2026-11-28")).toBe("31 dic 2025");
  });
});
