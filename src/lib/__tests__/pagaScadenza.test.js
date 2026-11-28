import { describe, it, expect, vi } from "vitest";
vi.mock("../supabase", () => ({ supabase: {} }));
import { prossimaData } from "../pagaScadenza";

describe("prossimaData", () => {
  it("mensile e annuale, con fine mese e cambio d'anno", () => {
    expect(prossimaData("2026-11-15", "mensile")).toBe("2026-12-15");
    expect(prossimaData("2026-12-10", "mensile")).toBe("2027-01-10");
    expect(prossimaData("2026-01-31", "mensile")).toBe("2026-02-28");
    expect(prossimaData("2028-02-29", "annuale")).toBe("2029-02-28");
  });
  it("una tantum: nessuna prossima", () => {
    expect(prossimaData("2026-11-15", "nessuna")).toBeNull();
    expect(prossimaData("2026-11-15", null)).toBeNull();
  });
});
