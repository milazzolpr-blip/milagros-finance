import { describe, it, expect, vi } from "vitest";
vi.mock("../supabase", () => ({ supabase: {} }));
vi.mock("../fetchAllTransactions", () => ({ fetchAllTransactions: () => [] }));
import { csvMovimenti } from "../backup";

describe("csvMovimenti", () => {
  it("ordina per data e scrive all'italiana", () => {
    const csv = csvMovimenti([
      { date: "2026-12-02", tipo: "uscita", importo: 12.5, voce: "Bar; centro", member_id: "l", detraibile: null },
      { date: "2026-12-01", tipo: "entrata", importo: 1500, voce: "Stipendio", member_id: "g" },
    ], { l: "Luca", g: "Giulia" }).split("\n");
    expect(csv[0]).toBe("Data;Tipo;Importo;Voce;Categoria;Sottocategoria;Pagamento;Chi;Detraibile;Note");
    expect(csv[1]).toBe("2026-12-01;entrata;1500,00;Stipendio;;;;Giulia;;");
    expect(csv[2]).toBe('2026-12-02;uscita;12,50;"Bar; centro";;;;Luca;;');
  });
});
