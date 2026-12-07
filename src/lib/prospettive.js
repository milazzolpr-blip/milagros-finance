// Analisi prospettiche (funzioni pure, testabili): dove andrà il saldo di casa nei prossimi
// 6, 12 e 24 mesi, con tre scenari, i rischi principali e alcune prove di stress.
//
// Metodo, in breve (spiegato anche nella pagina "Futuro"):
// - si guardano gli ultimi mesi completi con movimenti (fino a 24, i più recenti 12 per le medie);
// - scenario "atteso": entrate e uscite medie, con la loro tendenza (smorzata e limitata);
// - "prudente" e "ottimista": il saldo mensile si sposta come nei mesi peggiori e migliori
//   (25° e 75° percentile della vostra storia), con in più l'inflazione sulle spese nel prudente;
// - le scadenze singole già note (non ricorrenti) vengono tolte nel mese in cui arrivano.

import { addMonthsToMonth } from "./date";
import { mesiCompleti } from "./metriche";

const num = (t) => Number(t.importo) || 0;
export const ORIZZONTI = [6, 12, 24];
const INFLAZIONE_ANNUA = 0.02;

export function media(v) {
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0;
}

/** Quantile con interpolazione lineare (q tra 0 e 1). */
export function quantile(v, q) {
  if (!v.length) return 0;
  const s = v.slice().sort((a, b) => a - b);
  const pos = (s.length - 1) * q;
  const lo = Math.floor(pos), hi = Math.ceil(pos);
  return s[lo] + (s[hi] - s[lo]) * (pos - lo);
}

/** Pendenza (variazione al mese) della retta che meglio segue i valori, in ordine di tempo. */
export function pendenza(v) {
  const n = v.length;
  if (n < 3) return 0;
  const mx = (n - 1) / 2, my = media(v);
  let numer = 0, den = 0;
  v.forEach((y, x) => { numer += (x - mx) * (y - my); den += (x - mx) ** 2; });
  return den ? numer / den : 0;
}

/** Entrate, uscite e saldo degli ultimi `n` mesi completi che hanno movimenti (dal più vecchio). */
export function storiaMensile(tutte, oggi, n = 24) {
  const per = {};
  tutte.forEach((t) => {
    if (!t.mese) return;
    const r = per[t.mese] || (per[t.mese] = { mese: t.mese, entrate: 0, uscite: 0 });
    if (t.tipo === "entrata") r.entrate += num(t); else if (t.tipo === "uscita") r.uscite += num(t);
  });
  return mesiCompleti(oggi, n).filter((m) => per[m]).map((m) => ({ ...per[m], netto: per[m].entrate - per[m].uscite }));
}

/** Saldo accumulato di tutti i movimenti registrati. */
export function saldoAttuale(tutte) {
  return tutte.reduce((s, t) => s + (t.tipo === "entrata" ? num(t) : t.tipo === "uscita" ? -num(t) : 0), 0);
}

/**
 * La base delle proiezioni: medie degli ultimi 12 mesi con dati, tendenze e dispersione del saldo.
 * null se ci sono meno di 3 mesi completi (troppo pochi per dire qualcosa di serio).
 */
export function baseProiezione(tutte, oggi) {
  const storia = storiaMensile(tutte, oggi, 24);
  if (storia.length < 3) return null;
  const recenti = storia.slice(-12);
  const E = media(recenti.map((m) => m.entrate));
  const U = media(recenti.map((m) => m.uscite));
  // Tendenza smorzata (metà) e limitata a ±1% della media al mese: i dati di casa sono rumorosi.
  const limita = (p, m) => Math.max(-0.01 * m, Math.min(0.01 * m, p / 2));
  const tE = limita(pendenza(recenti.map((m) => m.entrate)), E);
  const tU = limita(pendenza(recenti.map((m) => m.uscite)), U);
  const netti = storia.map((m) => m.netto);
  const mediana = quantile(netti, 0.5);
  return {
    storia, mesi: storia.length, E, U, netto: E - U, tE, tU,
    // di quanto un mese "cattivo" o "buono" si scosta da quello tipico
    scartoGiu: Math.min(0, quantile(netti, 0.25) - mediana),
    scartoSu: Math.max(0, quantile(netti, 0.75) - mediana),
    mesiInRosso: recenti.filter((m) => m.netto < 0).length,
    mesiRecenti: recenti.length,
  };
}

/**
 * Le tre curve del saldo per i prossimi `n` mesi (k = 0 è oggi).
 * extraMensile: risparmio in più (o in meno, se negativo) al mese, per il simulatore "E se…".
 * straordinarie: [{ mese: "YYYY-MM", importo }] uscite già note da togliere in quel mese.
 * ritocchi: { usciteFattore, entrateFerme: { importo, mesi } } per le prove di stress.
 */
export function proiezione(base, saldo, oggi, { n = 24, extraMensile = 0, straordinarie = [], ritocchi = {} } = {}) {
  const meseOggi = oggi.slice(0, 7);
  const perMese = {};
  straordinarie.forEach((s) => { perMese[s.mese] = (perMese[s.mese] || 0) + Number(s.importo || 0); });
  const fattoreU = ritocchi.usciteFattore || 1;
  const punti = [{ k: 0, mese: meseOggi, prudente: saldo, atteso: saldo, ottimista: saldo }];
  let p = saldo, a = saldo, o = saldo;
  for (let k = 1; k <= n; k++) {
    const mese = addMonthsToMonth(meseOggi, k);
    const entrate = base.E + base.tE * k - (ritocchi.entrateFerme && k <= ritocchi.entrateFerme.mesi ? ritocchi.entrateFerme.importo : 0);
    const usciteAttese = (base.U + base.tU * k) * fattoreU;
    const inflazione = Math.pow(1 + INFLAZIONE_ANNUA, k / 12);
    const nettoAtteso = entrate - usciteAttese + extraMensile;
    const extra = perMese[mese] || 0;
    a += nettoAtteso - extra;
    p += entrate - usciteAttese * inflazione + extraMensile + base.scartoGiu - extra;
    o += nettoAtteso + base.scartoSu - extra;
    punti.push({ k, mese, prudente: p, atteso: a, ottimista: o });
  }
  return punti;
}

/** Scadenze singole (non ricorrenti) ancora da pagare entro `n` mesi, come uscite straordinarie. */
export function straordinarieDaScadenze(scadenze, oggi, n = 24) {
  const ultimo = addMonthsToMonth(oggi.slice(0, 7), n);
  return (scadenze || [])
    .filter((s) => s.stato === "da_pagare" && (!s.ricorrenza || s.ricorrenza === "nessuna") && s.importo && s.data_scadenza)
    .map((s) => ({ mese: s.data_scadenza < oggi ? addMonthsToMonth(oggi.slice(0, 7), 1) : s.data_scadenza.slice(0, 7), importo: Number(s.importo), titolo: s.titolo }))
    .filter((s) => s.mese <= ultimo);
}

/** Primo punto in cui una curva va sotto zero (null se non succede). */
export function primoSottoZero(punti, chiave) {
  return punti.find((x) => x.k > 0 && x[chiave] < 0) || null;
}

/** Quota delle entrate degli ultimi 12 mesi che arriva da ciascun membro (dalla più grande). */
export function quoteEntrate(tutte, oggi) {
  const mesi = new Set(mesiCompleti(oggi, 12));
  const per = {};
  let tot = 0;
  tutte.forEach((t) => {
    if (t.tipo !== "entrata" || !mesi.has(t.mese)) return;
    per[t.member_id || "?"] = (per[t.member_id || "?"] || 0) + num(t);
    tot += num(t);
  });
  return Object.entries(per).map(([memberId, totale]) => ({ memberId, totale, quota: tot ? totale / tot : 0, alMese: totale / 12 }))
    .sort((a, b) => b.totale - a.totale);
}

/**
 * I rischi principali, dal più serio. livello: "alto" | "medio" | "basso" | "ok".
 * fissiMensili: costi fissi al mese (ricorrenti + scadenze che si ripetono).
 * nomi: { memberId: nome } per dire di chi è l'entrata principale.
 */
export function rischi({ base, saldo, punti, fissiMensili = 0, quote = [], nomi = {}, prossimeScadenze = 0 }) {
  const out = [];
  const cuscinetto = base.U > 0 ? Math.max(0, saldo) / base.U : null;
  if (cuscinetto != null) {
    const m = cuscinetto.toFixed(1).replace(".", ",");
    if (cuscinetto < 3) out.push({ id: "cuscinetto", livello: "alto", titolo: "Cuscinetto sottile", testo: `Il saldo copre ${m} mesi di spese. Di solito si consiglia di tenerne da parte almeno 3, meglio 6.` });
    else if (cuscinetto < 6) out.push({ id: "cuscinetto", livello: "medio", titolo: "Cuscinetto da rinforzare", testo: `Il saldo copre ${m} mesi di spese: siete sopra la soglia minima di 3, l'obiettivo tipico è 6.` });
    else out.push({ id: "cuscinetto", livello: "ok", titolo: "Cuscinetto solido", testo: `Il saldo copre ${m} mesi di spese, sopra i 6 mesi consigliati.` });
  }

  const finePrudente = primoSottoZero(punti, "prudente");
  const fineAtteso = primoSottoZero(punti, "atteso");
  if (fineAtteso) out.push({ id: "esaurimento", livello: "alto", titolo: "Il saldo va sotto zero", testo: `Al ritmo attuale il saldo diventerebbe negativo tra ${fineAtteso.k} mesi. Serve ridurre le spese o aumentare le entrate.`, mese: fineAtteso.mese });
  else if (finePrudente) out.push({ id: "esaurimento", livello: "medio", titolo: "Attenzione ai mesi difficili", testo: `Se i prossimi mesi andassero come i vostri peggiori, il saldo andrebbe sotto zero tra ${finePrudente.k} mesi.`, mese: finePrudente.mese });

  if (base.E > 0) {
    const crescitaU = (base.tU * 12) / (base.U || 1), crescitaE = (base.tE * 12) / base.E;
    if (crescitaU - crescitaE > 0.03) {
      out.push({ id: "forbice", livello: "medio", titolo: "Le spese corrono più delle entrate", testo: `Nell'ultimo anno le spese tendono a crescere del ${Math.round(crescitaU * 100)}% annuo, le entrate del ${Math.round(crescitaE * 100)}%. Se continua, il margine si assottiglia.` });
    }
    const quotaFissi = fissiMensili / base.E;
    if (quotaFissi > 0.5) out.push({ id: "fissi", livello: "alto", titolo: "Costi fissi pesanti", testo: `Le spese fisse assorbono il ${Math.round(quotaFissi * 100)}% delle entrate: resta poco spazio per gli imprevisti. Una soglia prudente è sotto il 50%.` });
    else if (quotaFissi > 0.35) out.push({ id: "fissi", livello: "basso", titolo: "Costi fissi da tenere d'occhio", testo: `Le spese fisse sono il ${Math.round(quotaFissi * 100)}% delle entrate. Va bene, ma conviene non aggiungerne.` });
  }

  const principale = quote[0];
  if (principale && principale.quota > 0.7 && quote.length >= 1) {
    const altre = base.E - principale.alMese;
    const buco = base.U - altre;
    const dura = buco > 0 ? Math.max(0, saldo) / buco : null;
    const chi = nomi[principale.memberId] || "una sola persona";
    out.push({
      id: "dipendenza", livello: dura != null && dura < 6 ? "medio" : "basso", titolo: "Entrate concentrate",
      testo: `Il ${Math.round(principale.quota * 100)}% delle entrate arriva da ${chi}. ${dura != null ? `Se quell'entrata si fermasse, il saldo coprirebbe circa ${Math.floor(dura)} mesi.` : "Le altre entrate basterebbero comunque a coprire le spese."}`,
    });
  }

  if (base.mesiInRosso >= 4) out.push({ id: "rosso", livello: "medio", titolo: "Molti mesi in rosso", testo: `In ${base.mesiInRosso} degli ultimi ${base.mesiRecenti} mesi avete speso più di quanto è entrato.` });

  const usciteMesi = base.storia.slice(-12).map((m) => m.uscite);
  const mu = media(usciteMesi);
  const dev = Math.sqrt(media(usciteMesi.map((x) => (x - mu) ** 2)));
  if (mu > 0 && dev / mu > 0.35) out.push({ id: "irregolari", livello: "basso", titolo: "Spese molto irregolari", testo: `Da un mese all'altro le spese cambiano molto (di solito ±${Math.round((dev / mu) * 100)}%): le previsioni sono meno sicure, e un cuscinetto più ampio aiuta.` });

  if (base.E > 0 && prossimeScadenze > base.E) out.push({ id: "scadenze", livello: "basso", titolo: "Pagamenti importanti in arrivo", testo: `Nei prossimi 6 mesi ci sono scadenze per più di un mese di entrate: conviene tenerle presenti.` });

  const ordine = { alto: 0, medio: 1, basso: 2, ok: 3 };
  return out.sort((a, b) => ordine[a.livello] - ordine[b.livello]);
}

/** Prove di stress: il saldo atteso tra 12 mesi in alcune situazioni difficili, rispetto al normale. */
export function proveDiStress(base, saldo, oggi, { straordinarie = [], entrataPrincipale = 0 } = {}) {
  const a12 = (opz) => proiezione(base, saldo, oggi, { n: 12, straordinarie, ...opz })[12].atteso;
  const normale = a12({});
  const prove = [
    { id: "spese10", titolo: "Le spese salgono del 10%", saldo: a12({ ritocchi: { usciteFattore: 1.1 } }) },
    { id: "imprevisto", titolo: "Una spesa imprevista di 3.000 €", saldo: a12({ straordinarie: [...straordinarie, { mese: addMonthsToMonth(oggi.slice(0, 7), 1), importo: 3000 }] }) },
  ];
  if (entrataPrincipale > 0) prove.push({ id: "stop3", titolo: "L'entrata principale si ferma 3 mesi", saldo: a12({ ritocchi: { entrateFerme: { importo: entrataPrincipale, mesi: 3 } } }) });
  return { normale, prove: prove.map((p) => ({ ...p, differenza: p.saldo - normale })) };
}
