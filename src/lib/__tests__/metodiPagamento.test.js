import { describe, it, expect } from "vitest";
import { normalizzaMetodo, METODI_PAGAMENTO } from "../metodiPagamento";

describe("normalizzaMetodo", () => {
  it("unifica le varianti trovate nei dati", () => {
    expect(normalizzaMetodo("Cash")).toBe("Contanti");
    expect(normalizzaMetodo("Contati")).toBe("Contanti");
    expect(normalizzaMetodo("G Pay")).toBe("Google Pay");
    expect(normalizzaMetodo("C/C")).toBe("Conto Corrente");
    expect(normalizzaMetodo("Paypal")).toBe("PayPal");
    expect(normalizzaMetodo(" bancomt ")).toBe("Bancomat");
    expect(normalizzaMetodo("Bonifico Bancario")).toBe("Bonifico");
  });
  it("lascia stare metodi diversi e valori vuoti", () => {
    expect(normalizzaMetodo("F24")).toBe("F24");
    expect(normalizzaMetodo("Carta di Credito")).toBe("Carta di Credito");
    expect(normalizzaMetodo("")).toBeNull();
    expect(normalizzaMetodo(null)).toBeNull();
  });
  it("i nomi ufficiali restano uguali", () => {
    METODI_PAGAMENTO.forEach((m) => expect(normalizzaMetodo(m.key)).toBe(m.key));
  });
});
