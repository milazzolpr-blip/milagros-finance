import { daysInMonth } from "./date";

// Entrate "fisse" (stipendi, pensioni, assegni): quelle delle categorie che la famiglia ha segnato
// come fisse in Categorie. Se non ne ha segnata nessuna, le riconosciamo dal testo come riserva.
const PAROLE_FISSE = /stipendio|pensione|assegno unico/;
export const chiaveCategoria = (macro, micro) => `${(macro || "").toLowerCase()}|${(micro || "").toLowerCase()}`;

/** fisse: Set di chiavi "macro|micro" (vedi chiaveCategoria). Vuoto o assente = riconoscimento dal testo. */
export function isEntrataStandard(t, fisse) {
  if (t.tipo !== "entrata") return false;
  if (fisse && fisse.size) return fisse.has(chiaveCategoria(t.macro_categoria, t.micro_categoria)) || fisse.has(chiaveCategoria(t.macro_categoria, ""));
  return PAROLE_FISSE.test(`${t.voce || ""} ${t.micro_categoria || ""}`.toLowerCase());
}

/**
 * Quanto si può spendere al giorno da oggi a fine mese.
 * Base = media giornaliera storica delle entrate fisse × giorni del mese, così il numero
 * non dipende da quando arriva lo stipendio. Senza entrate fisse usa tutte le entrate.
 *
 * @param tutte  tutte le transazioni del workspace
 * @param oggi   "YYYY-MM-DD"
 */
export function calcolaCapacita(tutte, oggi, fisse) {
  const mese = oggi.slice(0, 7);
  const [anno, mm] = mese.split("-").map(Number);
  const giorniNelMese = daysInMonth(anno, mm);
  const giorno = Number(oggi.slice(8, 10));

  const speseMese = tutte.filter((t) => t.mese === mese && t.tipo === "uscita").reduce((s, t) => s + Number(t.importo), 0);

  const primaData = tutte.length ? tutte.reduce((min, t) => (t.date < min ? t.date : min), tutte[0].date) : null;
  const fineMese = new Date(anno, mm, 0);
  const giorniStorici = primaData ? Math.round((fineMese - new Date(primaData + "T00:00:00")) / 86400000) + 1 : giorniNelMese;

  const entrateStandard = tutte.filter((t) => isEntrataStandard(t, fisse)).reduce((s, t) => s + Number(t.importo), 0);
  const entrateTutte = tutte.filter((t) => t.tipo === "entrata").reduce((s, t) => s + Number(t.importo), 0);
  const baseStandard = giorniStorici ? entrateStandard / giorniStorici : 0;
  const baseGiornaliera = baseStandard > 0 ? baseStandard : (giorniStorici ? entrateTutte / giorniStorici : 0);

  const budgetMese = baseGiornaliera * giorniNelMese;
  const giorniRimanenti = giorniNelMese - giorno + 1;
  const residuoMese = budgetMese - speseMese;
  return {
    baseGiornaliera,
    budgetMese,
    speseMese,
    giorniNelMese,
    giorniRimanenti,
    residuoMese,
    perGiornoDaQui: giorniRimanenti > 0 ? residuoMese / giorniRimanenti : 0,
    pctSpeso: budgetMese > 0 ? Math.min(1, speseMese / budgetMese) : 0,
  };
}
