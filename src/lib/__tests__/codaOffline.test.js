import { describe, it, expect, vi, beforeEach } from "vitest";

const risposte = [];
const inseriti = [];
vi.mock("../supabase", () => ({
  supabase: { from: () => ({ insert: async (riga) => { inseriti.push(riga); return risposte.shift() || { error: null }; } }) },
}));

// Ambiente minimo del browser per la coda.
const store = {};
globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; } };
globalThis.window = { dispatchEvent: () => {} };
globalThis.Event = class { constructor(t) { this.type = t; } };

const { accoda, inAttesa, inviaCoda, erroreDiRete } = await import("../codaOffline");

describe("coda offline", () => {
  beforeEach(() => { delete store["fam-coda-offline"]; inseriti.length = 0; risposte.length = 0; });

  it("accoda con un id e invia tutto quando torna la rete", async () => {
    accoda({ voce: "Bar", importo: 1.2 });
    accoda({ voce: "Pane", importo: 2 });
    expect(inAttesa()).toHaveLength(2);
    expect(inAttesa()[0].id).toBeTruthy();
    expect(await inviaCoda()).toBe(2);
    expect(inAttesa()).toHaveLength(0);
  });

  it("si ferma se la rete manca ancora e considera inviata una riga già presente", async () => {
    accoda({ voce: "A" });
    accoda({ voce: "B" });
    risposte.push({ error: { code: "23505", message: "duplicate key" } }, { error: { message: "TypeError: Failed to fetch" } });
    expect(await inviaCoda()).toBe(1);
    expect(inAttesa().map((x) => x.voce)).toEqual(["B"]);
  });

  it("riconosce gli errori di rete", () => {
    expect(erroreDiRete({ message: "TypeError: Failed to fetch" })).toBe(true);
    expect(erroreDiRete({ message: "violates check constraint" })).toBe(false);
  });
});
