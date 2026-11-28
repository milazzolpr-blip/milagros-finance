import { daysInMonth } from "./date";

// Entrate "fisse": stipendi e assegno unico, riconosciuti dal testo della voce
// (nei dati importati categoria_entrata non è mai valorizzato).
export function isEntrataStandard(t) {
  if (t.tipo !== "entrata") return false;
  const voce = (t.voce || "").toLowerCase();
  return voce.includes("stipendio") || voce.includes("assegno unico");
}

/**
 * Quanto si può spendere al giorno da oggi a fine mese.
 * Base = media giornaliera storica delle entrate fisse × giorni del mese, così il numero
 * non dipende da quando arriva lo stipendio. Senza entrate fisse usa tutte le entrate.
 *
 * @param tutte  tutte le transazioni del workspace
 * @param oggi   "YYYY-MM-DD"
 */
export function calcolaCapacita(tutte, oggi) {
  const mese = oggi.slice(0, 7);
  const [anno, mm] = mese.split("-").map(Number);
  const giorniNelMese = daysInMonth(anno, mm);
  const giorno = Number(oggi.slice(8, 10));

  const speseMese = tutte.filter((t) => t.mese === mese && t.tipo === "uscita").reduce((s, t) => s + Number(t.importo), 0);

  const primaData = tutte.length ? tutte.reduce((min, t) => (t.date < min ? t.date : min), tutte[0].date) : null;
  const fineMese = new Date(anno, mm, 0);
  const giorniStorici = primaData ? Math.round((fineMese - new Date(primaData + "T00:00:00")) / 86400000) + 1 : giorniNelMese;

  const entrateStandard = tutte.filter(isEntrataStandard).reduce((s, t) => s + Number(t.importo), 0);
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
