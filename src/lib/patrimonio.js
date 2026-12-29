// Patrimonio netto (funzioni pure, testabili): saldo dei movimenti + beni − debiti, oggi e mese per mese.
//
// I soldi messi negli obiettivi non si sommano: metterli da parte non crea un'uscita in Quadra,
// quindi sono già dentro il saldo e contarli di nuovo gonfierebbe il totale.
//
// Voce: { id, tipo: "bene" | "debito", nome, categoria, dal, variazione_mensile }
// - dal: da quando c'è (prima vale 0); null = c'è da sempre
// - variazione_mensile: di quanto cambia da sola ogni mese (es. -400 per la quota capitale del mutuo)
// Valore: { voce_id, data, valore }: quanto valeva in una certa data.

import { addMonthsToMonth, daysInMonth, clampedDate } from "./date";

const cent = (n) => Math.round(n * 100) / 100;

/** Mesi interi passati da `a` a `b` (negativi se b è prima). */
function mesiTra(a, b) {
  if (b < a) return -mesiTra(b, a);
  const [ya, ma, ga] = a.split("-").map(Number);
  const [yb, mb, gb] = b.split("-").map(Number);
  const fineMese = gb === daysInMonth(yb, mb);
  return (yb - ya) * 12 + (mb - ma) - (gb < ga && !fineMese ? 1 : 0);
}

/**
 * Quanto vale una voce in una data: l'ultimo valore inserito fino a quel giorno, più la variazione
 * mensile. Prima del primo valore si parte da quello, all'indietro. Mai sotto zero.
 */
export function valoreVoce(voce, valori, data) {
  if (voce.dal && data < voce.dal) return 0;
  const suoi = valori.filter((v) => v.voce_id === voce.id).sort((a, b) => a.data.localeCompare(b.data));
  if (!suoi.length) return 0;
  const rif = suoi.filter((v) => v.data <= data).at(-1) || suoi[0];
  return Math.max(0, cent(Number(rif.valore) + (Number(voce.variazione_mensile) || 0) * mesiTra(rif.data, data)));
}

/** Il patrimonio in una data. */
export function patrimonioAl(data, { tx = [], voci = [], valori = [] }) {
  let saldo = 0;
  tx.forEach((t) => {
    if (t.date > data) return;
    if (t.tipo === "entrata") saldo += Number(t.importo) || 0; else if (t.tipo === "uscita") saldo -= Number(t.importo) || 0;
  });
  let beni = 0, debiti = 0;
  voci.forEach((v) => { const x = valoreVoce(v, valori, data); if (v.tipo === "debito") debiti += x; else beni += x; });
  return { data, saldo: cent(saldo), beni: cent(beni), debiti: cent(debiti), netto: cent(saldo + beni - debiti) };
}

/** La curva: fine di ogni mese negli ultimi `n` mesi (non prima del primo movimento) e, per ultimo, oggi. */
export function curvaPatrimonio(oggi, dati, n = 12) {
  const corrente = oggi.slice(0, 7);
  const primo = (dati.tx || []).reduce((m, t) => (t.date && (!m || t.date < m) ? t.date : m), null)?.slice(0, 7) || corrente;
  const punti = [];
  for (let k = n; k >= 1; k--) {
    const mese = addMonthsToMonth(corrente, -k);
    if (mese < primo) continue;
    const [y, m] = mese.split("-").map(Number);
    punti.push({ mese, ...patrimonioAl(clampedDate(y, m, 31), dati) });
  }
  punti.push({ mese: corrente, ...patrimonioAl(oggi, dati) });
  return punti;
}

export const CATEGORIE_BENI = [
  { key: "casa", label: "Casa" }, { key: "veicolo", label: "Auto e moto" }, { key: "conto", label: "Conto o contanti fuori da Quadra" },
  { key: "investimento", label: "Investimenti" }, { key: "altro", label: "Altro" },
];
export const CATEGORIE_DEBITI = [
  { key: "mutuo", label: "Mutuo" }, { key: "finanziamento", label: "Finanziamento" }, { key: "prestito", label: "Prestito da qualcuno" }, { key: "altro", label: "Altro" },
];

/** "12.500,50", "12500,5", "12500.50" e "12.500" → numero (NaN se non si capisce). */
export function leggiImporto(testo) {
  let s = String(testo ?? "").trim();
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  return /^\d+(\.\d*)?$/.test(s) ? Number(s) : NaN;
}
