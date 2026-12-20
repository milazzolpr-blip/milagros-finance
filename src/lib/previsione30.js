// Saldo previsto nei prossimi 30 giorni (funzioni pure, testabili).
// Parte dal saldo di oggi, aggiunge le entrate fisse nel giorno in cui arrivano di solito,
// toglie abbonamenti e scadenze nei loro giorni e la spesa di tutti i giorni distribuita.
// Risponde a: in che giorno sarò più a corto, e di quanto?
import { isEntrataStandard } from "./capacitaGiornaliera";
import { aggiungiGiorni, chiaveVoce } from "./radar";

const GIORNO = 86400000;
const mediana = (v) => {
  if (!v.length) return 0;
  const s = v.slice().sort((a, b) => a - b), m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const ultimoGiornoDelMese = (anno, mese) => new Date(Date.UTC(anno, mese, 0)).getUTCDate();

/**
 * Entrate fisse attese nei prossimi `n` giorni: per ogni voce fissa (stipendio, pensione, assegno)
 * il giorno del mese in cui arriva di solito e l'importo tipico degli ultimi 3 arrivi.
 * Se questo mese è già arrivata, si aspetta il mese prossimo.
 */
export function entrateAttese(tx, oggi, fisse, n = 30) {
  const da = aggiungiGiorni(oggi, -150);
  const per = new Map();
  tx.forEach((t) => {
    if (!isEntrataStandard(t, fisse) || !t.date || t.date < da) return;
    const k = chiaveVoce(t.micro_categoria) || chiaveVoce(t.voce);
    if (!per.has(k)) per.set(k, []);
    per.get(k).push(t);
  });
  const fine = aggiungiGiorni(oggi, n);
  const out = [];
  per.forEach((righe) => {
    if (righe.length < 2) return;
    const ord = righe.slice().sort((a, b) => a.date.localeCompare(b.date));
    const giorno = Math.round(mediana(ord.map((t) => Number(t.date.slice(8, 10)))));
    const importo = Math.round(mediana(ord.slice(-3).map((t) => Number(t.importo))) * 100) / 100;
    const meseOggi = oggi.slice(0, 7);
    const giaArrivata = ord.some((t) => t.date.slice(0, 7) === meseOggi);
    let [a, m] = meseOggi.split("-").map(Number);
    for (let i = 0; i < 3; i++) {
      const mese = `${a}-${String(m).padStart(2, "0")}`;
      const d = `${mese}-${String(Math.min(giorno, ultimoGiornoDelMese(a, m))).padStart(2, "0")}`;
      const saltaQuesto = i === 0 && giaArrivata;
      if (!saltaQuesto && d > oggi && d <= fine) out.push({ data: d, importo, voce: ord.at(-1).micro_categoria || ord.at(-1).voce, tipo: "entrata" });
      m++; if (m > 12) { m = 1; a++; }
    }
  });
  return out.sort((x, y) => x.data.localeCompare(y.data));
}

/**
 * Spesa di tutti i giorni: media giornaliera delle uscite degli ultimi 90 giorni, senza i ricorrenti
 * (già contati nei loro giorni) e senza le spese eccezionali (sopra `eccezionale` euro).
 */
export function spesaGiornaliera(tx, oggi, chiaviRicorrenti = new Set(), eccezionale = 500) {
  const da = aggiungiGiorni(oggi, -90);
  const tot = tx.filter((t) => t.tipo === "uscita" && t.date > da && t.date <= oggi && Number(t.importo) <= eccezionale
    && !chiaviRicorrenti.has(chiaveVoce(t.voce) || chiaveVoce(t.micro_categoria)))
    .reduce((s, t) => s + Number(t.importo), 0);
  return Math.round((tot / 90) * 100) / 100;
}

/**
 * Il saldo giorno per giorno. eventi: [{ data, importo, voce, tipo: "entrata"|"uscita" }].
 * Restituisce { giorni: [{ data, saldo, eventi }], minimo: { data, saldo }, finale }.
 */
export function previsione30(saldoOggi, oggi, { eventi = [], spesaAlGiorno = 0, n = 30 } = {}) {
  const giorniOut = [];
  let saldo = saldoOggi;
  let minimo = { data: oggi, saldo };
  for (let i = 1; i <= n; i++) {
    const data = aggiungiGiorni(oggi, i);
    const delGiorno = eventi.filter((e) => e.data === data);
    saldo -= spesaAlGiorno;
    delGiorno.forEach((e) => { saldo += e.tipo === "entrata" ? e.importo : -e.importo; });
    saldo = Math.round(saldo * 100) / 100;
    giorniOut.push({ data, saldo, eventi: delGiorno });
    if (saldo < minimo.saldo) minimo = { data, saldo };
  }
  return { giorni: [{ data: oggi, saldo: saldoOggi, eventi: [] }, ...giorniOut], minimo, finale: saldo };
}

/**
 * Uscite note dei prossimi giorni: scadenze da pagare e ricorrenti attivi (anche più volte se mensili).
 * Un ricorrente che ha già una scadenza con un nome simile non viene contato due volte.
 */
export function usciteAttese(ricorrenti, scadenze, oggi, n = 30) {
  const fine = aggiungiGiorni(oggi, n);
  const daScadenze = (scadenze || [])
    .filter((s) => s.stato === "da_pagare" && s.importo && s.data_scadenza && s.data_scadenza <= fine)
    .map((s) => ({ data: s.data_scadenza < oggi ? aggiungiGiorni(oggi, 1) : s.data_scadenza, importo: Number(s.importo), voce: s.titolo, tipo: "uscita", fonte: "scadenza" }))
    .filter((e) => e.data > oggi);
  const paroleScadenze = new Set(daScadenze.flatMap((e) => chiaveVoce(e.voce).split(" ").filter((p) => p.length >= 4)));
  const daRicorrenti = [];
  ricorrenti.filter((r) => r.attivo && r.prossima).forEach((r) => {
    if (chiaveVoce(r.voce).split(" ").some((p) => p.length >= 4 && paroleScadenze.has(p))) return;
    const passo = { mensile: 30, bimestrale: 61, trimestrale: 91, semestrale: 183, annuale: 365 }[r.frequenza];
    for (let d = r.prossima; d <= fine; d = aggiungiGiorni(d, passo)) {
      if (d > oggi) daRicorrenti.push({ data: d, importo: r.importo, voce: r.voce, tipo: "uscita", fonte: "ricorrente" });
    }
  });
  return [...daScadenze, ...daRicorrenti].sort((a, b) => a.data.localeCompare(b.data));
}

export const _GIORNO = GIORNO;
