// Previsioni sulle scadenze (funzioni pure, testabili).
import { addMonthsToMonth, clampedDate } from "./date";

/** Date delle prossime occorrenze di una scadenza fino al mese `ultimoMese` incluso ("YYYY-MM"). */
function occorrenze(s, ultimoMese) {
  const [y, m, d] = s.data_scadenza.split("-").map(Number);
  const passo = s.ricorrenza === "mensile" ? 1 : s.ricorrenza === "annuale" ? 12 : 0;
  const out = [];
  for (let i = 0; i < 400; i++) {
    const mese = addMonthsToMonth(`${y}-${String(m).padStart(2, "0")}`, i * passo);
    if (mese > ultimoMese) break;
    const [yy, mm] = mese.split("-").map(Number);
    out.push({ data: clampedDate(yy, mm, d), stimata: i > 0 });
    if (!passo) break;
  }
  return out;
}

/**
 * Quanto c'è da pagare mese per mese, da questo mese per `n` mesi.
 * Le scadenze che si ripetono vengono proiettate in avanti (stimate, stesso importo);
 * quelle già scadute e non pagate finiscono nel mese corrente.
 */
export function previsioneScadenze(scadenze, oggi, n = 6) {
  const meseOggi = oggi.slice(0, 7);
  const mesi = Array.from({ length: n }, (_, i) => addMonthsToMonth(meseOggi, i));
  const ultimo = mesi[mesi.length - 1];
  const per = Object.fromEntries(mesi.map((m) => [m, { mese: m, totale: 0, voci: [] }]));
  scadenze.filter((s) => s.stato === "da_pagare").forEach((s) => {
    occorrenze(s, ultimo).forEach((o) => {
      const scaduta = o.data < oggi;
      const mese = scaduta ? meseOggi : o.data.slice(0, 7);
      if (!per[mese]) return;
      per[mese].totale += Number(s.importo || 0);
      per[mese].voci.push({ id: s.id, titolo: s.titolo, importo: Number(s.importo || 0), data: o.data, stimata: o.stimata, scaduta });
    });
  });
  mesi.forEach((m) => per[m].voci.sort((a, b) => a.data.localeCompare(b.data)));
  return mesi.map((m) => per[m]);
}

/** Costo di un anno delle scadenze che si ripetono (una sola volta per serie: quella ancora da pagare). */
export function costoAnnuoScadenze(scadenze) {
  return scadenze
    .filter((s) => s.stato === "da_pagare" && (s.ricorrenza === "mensile" || s.ricorrenza === "annuale"))
    .reduce((t, s) => t + Number(s.importo || 0) * (s.ricorrenza === "mensile" ? 12 : 1), 0);
}

/** Pagate in un anno ("YYYY"): quante e quanto. */
export function pagateNellAnno(scadenze, anno) {
  const p = scadenze.filter((s) => s.stato === "pagato" && (s.data_pagamento || s.data_scadenza).startsWith(anno));
  return { numero: p.length, totale: p.reduce((t, s) => t + Number(s.importo || 0), 0) };
}

/**
 * Obiettivo di risparmio: ritmo degli ultimi 3 mesi e data stimata di arrivo.
 * movimenti: [{ importo, tipo: "deposito"|"prelievo", date }]
 */
export function ritmoRisparmio(movimenti, saldo, target, oggi) {
  const da = addMonthsToMonth(oggi.slice(0, 7), -3) + oggi.slice(7);
  const netto = movimenti.filter((m) => m.date && m.date > da && m.date <= oggi)
    .reduce((t, m) => t + (m.tipo === "deposito" ? Number(m.importo) : -Number(m.importo)), 0);
  const alMese = netto / 3;
  if (!target || saldo >= target) return { alMese, arrivo: null };
  if (alMese <= 0) return { alMese, arrivo: null };
  const mesi = Math.ceil((target - saldo) / alMese);
  return { alMese, arrivo: addMonthsToMonth(oggi.slice(0, 7), mesi), mesi };
}
