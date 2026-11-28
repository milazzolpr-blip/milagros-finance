import { describe, it, expect, vi } from "vitest";
vi.mock("../supabase", () => ({ supabase: {} }));
import { nuoviAvvisiBudget, testoAvviso } from "../checkBudgetAlerts";

const limiti = { Casa: { limit: 500, thresholds: [70, 100] }, Svago: { limit: 100, thresholds: [70, 100] } };

describe("nuoviAvvisiBudget", () => {
  it("sotto la prima soglia nessun avviso", () => {
    expect(nuoviAvvisiBudget({ Casa: 300 }, limiti, new Set())).toEqual([]);
  });
  it("al 70% avvisa una volta", () => {
    const a = nuoviAvvisiBudget({ Casa: 350 }, limiti, new Set());
    expect(a.map((x) => [x.macro, x.soglia])).toEqual([["Casa", 70]]);
    expect(nuoviAvvisiBudget({ Casa: 360 }, limiti, new Set(["Casa|70"]))).toEqual([]);
  });
  it("saltando oltre il limite manda solo l'avviso del 100%", () => {
    const a = nuoviAvvisiBudget({ Svago: 130 }, limiti, new Set());
    expect(a.map((x) => x.soglia)).toEqual([100]);
  });
  it("dopo il 70% notificato, al 100% avvisa di nuovo", () => {
    const a = nuoviAvvisiBudget({ Casa: 510 }, limiti, new Set(["Casa|70"]));
    expect(a.map((x) => x.soglia)).toEqual([100]);
  });
  it("ignora categorie con avvisi disattivati o senza limite", () => {
    expect(nuoviAvvisiBudget({ X: 999 }, { X: { limit: 100, enabled: false } }, new Set())).toEqual([]);
    expect(nuoviAvvisiBudget({ X: 999 }, { X: { limit: 0 } }, new Set())).toEqual([]);
  });
  it("senza soglie configurate usa 70 e 100", () => {
    expect(nuoviAvvisiBudget({ X: 75 }, { X: { limit: 100, thresholds: [] } }, new Set())[0].soglia).toBe(70);
  });
});

describe("testoAvviso", () => {
  it("testo chiaro per soglia e superamento", () => {
    expect(testoAvviso({ macro: "Casa", soglia: 70, pct: 72.4, speso: 362, limit: 500 })).toMatch(/^Casa: hai usato il 72% del budget/);
    expect(testoAvviso({ macro: "Casa", soglia: 100, pct: 102, speso: 510, limit: 500 })).toMatch(/^Casa: budget superato/);
  });
});
