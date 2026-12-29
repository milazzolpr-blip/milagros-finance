// Mesi pesanti (funzioni pure, testabili): quali mesi dell'anno costano di più di solito,
// per quali categorie, e quanto mettere da parte al mese per arrivarci pronti.
//
// Metodo: si usano solo i mesi completi. Per ogni mese dell'anno (gennaio… dicembre) si fa la media
// delle uscite negli anni disponibili; il "mese normale" è la media dei dodici. Pesante = almeno il 10% sopra.

import { addMonthsToMonth } from "./date";

export const NOMI_MESI = ["Gennaio", "Febbraio", "Marzo", "Aprile", "Maggio", "Giugno", "Luglio", "Agosto", "Settembre", "Ottobre", "Novembre", "Dicembre"];
const SOGLIA = 0.1;
const media = (v) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0);
const cent = (n) => Math.round(n * 100) / 100;

/**
 * null se non c'è almeno un mese completo per ciascuno dei dodici mesi dell'anno: con meno
 * il confronto tra mesi non avrebbe senso.
 * Altrimenti { mesi: [12], normale, pesanti, eccesso, alMese, prossimo, anniMinimi }.
 */
export function mesiPesanti(tutte, oggi) {
  const corrente = oggi.slice(0, 7);
  const per = {}; // "YYYY-MM" -> { totale, categorie }
  let primaData = null;
  tutte.forEach((t) => {
    if (!t.date) return;
    if (!primaData || t.date < primaData) primaData = t.date;
    const mese = t.date.slice(0, 7);
    if (mese >= corrente) return;
    const r = per[mese] || (per[mese] = { totale: 0, categorie: {} });
    if (t.tipo !== "uscita") return;
    const v = Number(t.importo) || 0;
    const c = t.macro_categoria || "Senza categoria";
    r.totale += v;
    r.categorie[c] = (r.categorie[c] || 0) + v;
  });
  // Il primo mese conta solo se registrato dall'inizio.
  if (primaData && Number(primaData.slice(8, 10)) > 5) delete per[primaData.slice(0, 7)];

  const gruppi = Array.from({ length: 12 }, () => []);
  Object.keys(per).sort().forEach((m) => gruppi[Number(m.slice(5, 7)) - 1].push({ mese: m, ...per[m] }));
  if (gruppi.some((g) => g.length === 0)) return null;

  const medie = gruppi.map((g) => media(g.map((x) => x.totale)));
  const normale = media(medie);
  if (!(normale > 0)) return null;

  // Media di ogni categoria per mese dell'anno, e il suo valore tipico sui dodici mesi.
  const categorie = [...new Set(gruppi.flat().flatMap((x) => Object.keys(x.categorie)))];
  const catMese = Object.fromEntries(categorie.map((c) => [c, gruppi.map((g) => media(g.map((x) => x.categorie[c] || 0)))]));

  const mesi = gruppi.map((g, i) => {
    const differenza = medie[i] - normale;
    const cause = categorie.map((c) => ({ categoria: c, inPiu: cent(catMese[c][i] - media(catMese[c])) }))
      .filter((x) => x.inPiu >= Math.max(30, normale * 0.02)).sort((a, b) => b.inPiu - a.inPiu).slice(0, 3);
    return {
      n: i + 1, nome: NOMI_MESI[i], media: cent(medie[i]), differenza: cent(differenza), scarto: differenza / normale,
      pesante: differenza / normale >= SOGLIA, cause,
      anni: g.map((x) => ({ anno: x.mese.slice(0, 4), mese: x.mese, totale: cent(x.totale) })),
      // sopra il normale in tutti gli anni visti (almeno due): un'abitudine, non un caso
      costante: g.length >= 2 && g.every((x) => x.totale > normale),
    };
  });

  // Quando torna ciascun mese pesante, dal prossimo mese in poi.
  const pesanti = Array.from({ length: 12 }, (_, k) => {
    const quando = addMonthsToMonth(corrente, k + 1);
    return { ...mesi[Number(quando.slice(5, 7)) - 1], quando, traMesi: k + 1 };
  }).filter((m) => m.pesante);
  const eccesso = pesanti.reduce((s, m) => s + m.differenza, 0);
  return {
    mesi, normale: cent(normale), pesanti, eccesso: cent(eccesso), alMese: cent(eccesso / 12),
    prossimo: pesanti[0] || null, anniMinimi: Math.min(...gruppi.map((g) => g.length)),
  };
}
