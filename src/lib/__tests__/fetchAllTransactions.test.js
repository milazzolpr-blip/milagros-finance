import { describe, it, expect, vi, beforeEach } from "vitest";

// Un finto Supabase: "righe" è il contenuto della tabella; conteggio può essere sbagliato apposta.
let righe = [];
let conteggio = null;
let colonneChieste = [];
let richiestePagine = 0;
vi.mock("../supabase", () => ({
  supabase: {
    from: () => {
      const q = { _range: null, _head: false };
      q.select = (col, opz) => { if (opz?.head) q._head = true; else colonneChieste.push(col); return q; };
      q.eq = () => q;
      q.order = () => q;
      q.range = (a, b) => { q._range = [a, b]; richiestePagine++; return q; };
      q.then = (ok) => ok(q._head ? { count: conteggio ?? righe.length, error: null } : { data: righe.slice(q._range[0], q._range[1] + 1), error: null });
      return q;
    },
  },
}));
const { scaricaTutte, fetchAllTransactions, invalidateTransactions } = await import("../fetchAllTransactions");

const crea = (n) => Array.from({ length: n }, (_, i) => ({ id: `t${i}` }));

describe("scaricaTutte", () => {
  beforeEach(() => { righe = []; conteggio = null; colonneChieste = []; });

  it("scarica tutte le pagine, anche più di 4, senza perdere righe", async () => {
    righe = crea(5250);
    const tutte = await scaricaTutte("ws");
    expect(tutte).toHaveLength(5250);
    expect(new Set(tutte.map((t) => t.id)).size).toBe(5250);
  });
  it("prende anche le righe arrivate dopo il conteggio", async () => {
    righe = crea(2300);
    conteggio = 2000; // nel frattempo ne sono state aggiunte 300
    expect(await scaricaTutte("ws")).toHaveLength(2300);
  });
  it("con la casa vuota restituisce un elenco vuoto", async () => {
    expect(await scaricaTutte("ws")).toEqual([]);
  });
  it("chiede solo le colonne utili, tutte per il backup", async () => {
    righe = crea(3);
    await scaricaTutte("ws");
    await scaricaTutte("ws", { colonne: "*" });
    expect(colonneChieste[0]).not.toContain("workspace_id");
    expect(colonneChieste[0]).toContain("importo");
    expect(colonneChieste[1]).toBe("*");
  });
});

describe("cache transazioni", () => {
  beforeEach(() => {
    invalidateTransactions();
    righe = [{ id: "1", mese: "2026-11", importo: 10 }, { id: "2", mese: "2026-10", importo: 20 }];
    conteggio = null;
    richiestePagine = 0;
  });

  it("chiamate parallele (mese, mese precedente, tutte) fanno un solo download", async () => {
    const [nov, ott, tutte] = await Promise.all([
      fetchAllTransactions("ws", { mese: "2026-11" }),
      fetchAllTransactions("ws", { mese: "2026-10" }),
      fetchAllTransactions("ws"),
    ]);
    expect(richiestePagine).toBe(1);
    expect(nov.map((t) => t.id)).toEqual(["1"]);
    expect(ott.map((t) => t.id)).toEqual(["2"]);
    expect(tutte).toHaveLength(2);
  });

  it("dopo una modifica (invalidate) riscarica", async () => {
    await fetchAllTransactions("ws");
    invalidateTransactions();
    await fetchAllTransactions("ws");
    expect(richiestePagine).toBe(2);
  });

  it("restituisce array nuovi: chi riordina non tocca la cache", async () => {
    const a = await fetchAllTransactions("ws");
    a.reverse();
    const b = await fetchAllTransactions("ws");
    expect(b[0].id).toBe("1");
  });
});
