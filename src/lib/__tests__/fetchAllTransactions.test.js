import { describe, it, expect, vi, beforeEach } from "vitest";

const righe = [
  { id: "1", mese: "2026-11", importo: 10 },
  { id: "2", mese: "2026-10", importo: 20 },
];
const range = vi.fn(async () => ({ data: righe, error: null }));
const query = { select: () => query, eq: () => query, order: () => query, range };
vi.mock("../supabase", () => ({ supabase: { from: () => query } }));

import { fetchAllTransactions, invalidateTransactions } from "../fetchAllTransactions";

describe("cache transazioni", () => {
  beforeEach(() => { invalidateTransactions(); range.mockClear(); });

  it("chiamate parallele (mese, mese precedente, tutte) fanno un solo download", async () => {
    const [nov, ott, tutte] = await Promise.all([
      fetchAllTransactions("ws", { mese: "2026-11" }),
      fetchAllTransactions("ws", { mese: "2026-10" }),
      fetchAllTransactions("ws"),
    ]);
    expect(range).toHaveBeenCalledTimes(1);
    expect(nov.map((t) => t.id)).toEqual(["1"]);
    expect(ott.map((t) => t.id)).toEqual(["2"]);
    expect(tutte).toHaveLength(2);
  });

  it("dopo una modifica (invalidate) riscarica", async () => {
    await fetchAllTransactions("ws");
    invalidateTransactions();
    await fetchAllTransactions("ws");
    expect(range).toHaveBeenCalledTimes(2);
  });

  it("restituisce array nuovi: chi riordina non tocca la cache", async () => {
    const a = await fetchAllTransactions("ws");
    a.reverse();
    const b = await fetchAllTransactions("ws");
    expect(b[0].id).toBe("1");
  });
});
