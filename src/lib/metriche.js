// Metriche di finanza familiare (funzioni pure, testabili).
//
// Ispirate alle pratiche più diffuse di finanza personale:
// - tasso di risparmio (obiettivo tipico ≥ 20% delle entrate)
// - regola 50/30/20: ~50% necessità, ~30% desideri, ~20% risparmio
// - fondo di emergenza: liquidità pari a 3-6 mesi di spese
// - spese fisse sotto il ~50% delle entrate
// - proiezione di fine mese e confronto con la propria media
// - anomalie per categoria e "piccole spese" che sommate pesano

import { daysInMonth, addMonthsToMonth } from "./date";

const somma = (arr) => arr.reduce((s, t) => s + Number(t.importo), 0);
const uscite = (tx) => tx.filter((t) => t.tipo === "uscita");
const entrate = (tx) => tx.filter((t) => t.tipo === "entrata");

/** Gli ultimi n mesi COMPLETI prima di quello di `oggi` (dal più vecchio al più recente). */
export function mesiCompleti(oggi, n) {
  const corrente = oggi.slice(0, 7);
  return Array.from({ length: n }, (_, i) => addMonthsToMonth(corrente, -(n - i)));
}

export function totaliMese(tutte, mese) {
  const tx = tutte.filter((t) => t.mese === mese);
  return { entrate: somma(entrate(tx)), uscite: somma(uscite(tx)) };
}

/** Andamento mensile degli ultimi n mesi completi + quello in corso. */
export function andamento(tutte, oggi, n = 6) {
  return [...mesiCompleti(oggi, n - 1), oggi.slice(0, 7)].map((mese) => ({ mese, ...totaliMese(tutte, mese) }));
}

/** Solo i mesi in cui c'è almeno un movimento (per non abbassare le medie con mesi vuoti). */
function mesiConDati(tutte, mesi) {
  const presenti = new Set(tutte.map((t) => t.mese));
  return mesi.filter((m) => presenti.has(m));
}

/** Tasso di risparmio: quanta parte delle entrate resta. Ultimi 12 mesi completi e mese corrente. */
export function tassoRisparmio(tutte, oggi) {
  const mesi = mesiConDati(tutte, mesiCompleti(oggi, 12));
  const tx = tutte.filter((t) => mesi.includes(t.mese));
  const E = somma(entrate(tx)), U = somma(uscite(tx));
  const cor = totaliMese(tutte, oggi.slice(0, 7));
  return {
    dodiciMesi: E > 0 ? (E - U) / E : null,
    meseCorrente: cor.entrate > 0 ? (cor.entrate - cor.uscite) / cor.entrate : null,
    mesiConsiderati: mesi.length,
  };
}

// ---------- Necessità / desideri (regola 50/30/20) ----------
// Classificazione per parole chiave su categoria e sottocategoria. È una stima: le categorie
// sono libere, quindi ciò che non è riconosciuto finisce in "altro" e viene mostrato a parte.
const NECESSITA = ["casa", "affitto", "mutuo", "bollett", "luce", "gas", "acqua", "condominio", "spesa", "supermercato", "alimentari",
  "cibo", "salute", "farmac", "medic", "dentist", "scuola", "asilo", "libri", "trasport", "macchin", "auto", "benzina", "gasolio",
  "carburante", "assicura", "bollo", "tasse", "imposte", "f24", "telefon", "internet", "ricaric", "figli", "noah", "bambin", "pannolin", "cani", "veterinar"];
const DESIDERI = ["svago", "ristorant", "pizzeria", "bar", "caff", "aperitiv", "viagg", "vacanz", "regal", "abbigliament", "vestit",
  "shopping", "hobby", "sport", "palestra", "fumo", "sigarett", "svapo", "abbonament", "netflix", "spotify", "giochi", "cinema", "feste", "beneficenza", "amazon"];

export function classificaSpesa(t) {
  const testo = `${t.micro_categoria || ""} ${t.macro_categoria || ""} ${t.voce || ""}`.toLowerCase();
  // Prima la sottocategoria (più precisa), poi il resto.
  const micro = (t.micro_categoria || "").toLowerCase();
  if (micro && DESIDERI.some((k) => micro.includes(k))) return "desideri";
  if (micro && NECESSITA.some((k) => micro.includes(k))) return "necessita";
  if (DESIDERI.some((k) => testo.includes(k))) return "desideri";
  if (NECESSITA.some((k) => testo.includes(k))) return "necessita";
  return "altro";
}

/** Regola 50/30/20 sugli ultimi `n` mesi completi con dati: percentuali sulle entrate. */
export function regola503020(tutte, oggi, n = 3) {
  const mesi = mesiConDati(tutte, mesiCompleti(oggi, n));
  const tx = tutte.filter((t) => mesi.includes(t.mese));
  const E = somma(entrate(tx));
  const per = { necessita: 0, desideri: 0, altro: 0 };
  uscite(tx).forEach((t) => { per[classificaSpesa(t)] += Number(t.importo); });
  const U = per.necessita + per.desideri + per.altro;
  if (E <= 0) return null;
  return {
    mesi: mesi.length,
    necessita: per.necessita / E,
    desideri: per.desideri / E,
    altro: per.altro / E,
    risparmio: (E - U) / E,
    importi: per,
  };
}

/** Spesa media mensile degli ultimi n mesi completi con dati (totale e solo necessità). */
export function spesaMediaMensile(tutte, oggi, n = 6) {
  const mesi = mesiConDati(tutte, mesiCompleti(oggi, n));
  if (!mesi.length) return { totale: 0, necessita: 0, mesi: 0 };
  const u = uscite(tutte.filter((t) => mesi.includes(t.mese)));
  return {
    totale: somma(u) / mesi.length,
    necessita: somma(u.filter((t) => classificaSpesa(t) === "necessita")) / mesi.length,
    entrate: somma(entrate(tutte.filter((t) => mesi.includes(t.mese)))) / mesi.length,
    mesi: mesi.length,
  };
}

/** Fondo di emergenza: per quanti mesi la liquidità copre le spese (obiettivo 3-6). */
export function fondoEmergenza(liquidita, spesaMensile) {
  if (!spesaMensile || spesaMensile <= 0) return null;
  return Math.max(0, liquidita) / spesaMensile;
}

/**
 * Proiezione di fine mese: al ritmo attuale quanto si spenderà, confronto con la media
 * degli ultimi 3 mesi e saldo previsto (entrate: quelle già arrivate o la media, se maggiore).
 */
export function proiezioneMese(tutte, oggi) {
  const mese = oggi.slice(0, 7);
  const [a, m] = mese.split("-").map(Number);
  const giorniMese = daysInMonth(a, m);
  const giorno = Number(oggi.slice(8, 10));
  const { entrate: E, uscite: U } = totaliMese(tutte, mese);
  const media = spesaMediaMensile(tutte, oggi, 3);
  const previsto = giorno > 0 ? (U / giorno) * giorniMese : U;
  const entratePreviste = Math.max(E, media.entrate || 0);
  return {
    spesoFinora: U,
    previsto,
    mediaUscite: media.totale,
    scostamento: media.totale > 0 ? (previsto - media.totale) / media.totale : null,
    saldoPrevisto: entratePreviste - previsto,
    giorniRimanenti: giorniMese - giorno,
  };
}

/**
 * Categorie che questo mese corrono più del solito. Il confronto è con quanto era stato speso
 * ENTRO LO STESSO GIORNO del mese nei 3 mesi precedenti: così l'affitto pagato il 2 non sembra
 * un'anomalia a metà mese.
 */
export function anomalieCategorie(tutte, oggi, { soglia = 0.3, minimo = 25 } = {}) {
  const mese = oggi.slice(0, 7);
  const giorno = Number(oggi.slice(8, 10));
  const mesi = mesiConDati(tutte, mesiCompleti(oggi, 3));
  if (!mesi.length) return [];
  const perCat = (tx) => uscite(tx).reduce((acc, t) => { const k = t.macro_categoria || "Senza categoria"; acc[k] = (acc[k] || 0) + Number(t.importo); return acc; }, {});
  const ora = perCat(tutte.filter((t) => t.mese === mese));
  const primaAdOggi = perCat(tutte.filter((t) => mesi.includes(t.mese) && Number(t.date.slice(8, 10)) <= giorno));
  return Object.entries(ora)
    .map(([cat, imp]) => {
      const atteso = (primaAdOggi[cat] || 0) / mesi.length;
      return { categoria: cat, speso: imp, atteso, differenza: imp - atteso, variazione: atteso > 0 ? (imp - atteso) / atteso : null };
    })
    .filter((x) => x.differenza >= minimo && (x.variazione == null || x.variazione >= soglia))
    .sort((x, y) => y.differenza - x.differenza)
    .slice(0, 3);
}

/** Piccole spese frequenti (sotto `limite` €) negli ultimi 90 giorni, con il costo su un anno. */
export function piccoleSpese(tutte, oggi, { limite = 10, giorni = 90, minVolte = 6 } = {}) {
  const inizio = new Date(oggi + "T00:00:00");
  inizio.setDate(inizio.getDate() - giorni);
  const da = `${inizio.getFullYear()}-${String(inizio.getMonth() + 1).padStart(2, "0")}-${String(inizio.getDate()).padStart(2, "0")}`;
  const gruppi = {};
  uscite(tutte).filter((t) => t.date >= da && t.date <= oggi && Number(t.importo) < limite).forEach((t) => {
    const k = t.micro_categoria || t.voce || "Altro";
    gruppi[k] = gruppi[k] || { nome: k, volte: 0, totale: 0 };
    gruppi[k].volte++;
    gruppi[k].totale += Number(t.importo);
  });
  return Object.values(gruppi)
    .filter((g) => g.volte >= minVolte)
    .map((g) => ({ ...g, allAnno: (g.totale / giorni) * 365, media: g.totale / g.volte }))
    .sort((x, y) => y.allAnno - x.allAnno)
    .slice(0, 3);
}

/** Costi fissi al mese: spese ricorrenti + scadenze che si ripetono. */
export function costiFissiMensili(ricorrenti = [], scadenze = []) {
  const voci = [];
  ricorrenti.filter((r) => r.status === "active").forEach((r) => {
    const imp = Number(r.importo) || 0;
    const mensile = r.frequenza === "annuale" ? imp / 12 : r.frequenza === "settimanale" ? (imp * 52) / 12 : imp;
    voci.push({ nome: r.nome, mensile });
  });
  // Per le scadenze ricorrenti si conta una sola occorrenza per titolo (la più recente).
  const viste = new Set();
  [...scadenze].sort((x, y) => (x.data_scadenza < y.data_scadenza ? 1 : -1)).forEach((s) => {
    if (!s.importo || !["mensile", "annuale"].includes(s.ricorrenza) || viste.has(s.titolo)) return;
    viste.add(s.titolo);
    voci.push({ nome: s.titolo, mensile: s.ricorrenza === "annuale" ? Number(s.importo) / 12 : Number(s.importo) });
  });
  return { totale: voci.reduce((x, v) => x + v.mensile, 0), voci: voci.sort((x, y) => y.mensile - x.mensile) };
}

const euro0 = (n) => `${Math.round(n).toLocaleString("it-IT")} €`;
const pct = (n) => `${Math.round(n * 100)}%`;

/**
 * Suggerimenti concreti, in ordine di importanza. Ognuno ha un tono (ok / attenzione / allarme),
 * un titolo breve e un testo che dice cosa fare.
 */
export function suggerimenti({ tasso, regola, fondo, proiezione, anomalie, piccole, fissi, mediaEntrate }) {
  const out = [];
  if (proiezione && proiezione.saldoPrevisto < 0) {
    out.push({ tono: "allarme", titolo: "Mese in rosso", testo: `A questo ritmo il mese chiude a ${euro0(proiezione.saldoPrevisto)}. Per pareggiare servirebbero circa ${euro0(-proiezione.saldoPrevisto / Math.max(1, proiezione.giorniRimanenti))} in meno al giorno fino a fine mese.` });
  } else if (proiezione?.scostamento != null && proiezione.scostamento > 0.15) {
    out.push({ tono: "attenzione", titolo: "Più spese del solito", testo: `Questo mese state spendendo il ${pct(proiezione.scostamento)} in più della vostra media: a fine mese circa ${euro0(proiezione.previsto)} contro ${euro0(proiezione.mediaUscite)}.` });
  }
  if (anomalie?.length) {
    const a = anomalie[0];
    out.push({ tono: "attenzione", titolo: `${a.categoria} in aumento`, testo: `Finora ${euro0(a.speso)}, di solito a questo punto del mese ${euro0(a.atteso)}. Tenerla d'occhio vale ${euro0(a.differenza)} questo mese.` });
  }
  if (tasso?.dodiciMesi != null && tasso.dodiciMesi < 0.1) {
    const obiettivo = mediaEntrate ? mediaEntrate * (0.1 - tasso.dodiciMesi) : null;
    out.push({ tono: tasso.dodiciMesi < 0 ? "allarme" : "attenzione", titolo: "Risparmio basso", testo: `Nell'ultimo anno avete messo da parte il ${pct(tasso.dodiciMesi)} delle entrate. Arrivare al 10%${obiettivo ? ` vuol dire circa ${euro0(obiettivo)} in meno di spese al mese` : ""}; l'obiettivo consigliato è il 20%.` });
  }
  if (fondo != null && fondo < 3) {
    out.push({ tono: fondo < 1 ? "allarme" : "attenzione", titolo: "Cuscinetto corto", testo: `I soldi messi da parte coprono ${fondo.toFixed(1).replace(".", ",")} mesi di spese. Di solito si consiglia di arrivare a 3-6 mesi, per imprevisti come una spesa medica o la macchina.` });
  }
  if (regola && regola.desideri > 0.35) {
    out.push({ tono: "attenzione", titolo: "Desideri sopra il 30%", testo: `Svago, ristoranti, viaggi e simili pesano il ${pct(regola.desideri)} delle entrate. Riportarli al 30% libera circa ${euro0((regola.desideri - 0.3) * (mediaEntrate || 0))} al mese.` });
  }
  if (piccole?.length) {
    const p = piccole[0];
    out.push({ tono: "info", titolo: `${p.nome}: ${euro0(p.allAnno)} l'anno`, testo: `${p.volte} volte negli ultimi 3 mesi, ${euro0(p.media)} ciascuna. Sono piccole cifre, ma in un anno fanno ${euro0(p.allAnno)}: dimezzarle vale ${euro0(p.allAnno / 2)}.` });
  }
  if (fissi && mediaEntrate && fissi.totale / mediaEntrate > 0.5) {
    out.push({ tono: "attenzione", titolo: "Spese fisse alte", testo: `Abbonamenti e scadenze ricorrenti valgono il ${pct(fissi.totale / mediaEntrate)} delle entrate. Rivedere i contratti più cari (${fissi.voci.slice(0, 2).map((v) => v.nome).join(", ")}) è il risparmio più facile da mantenere.` });
  }
  if (!out.length) {
    out.push({ tono: "ok", titolo: "Tutto in ordine", testo: tasso?.dodiciMesi != null ? `State mettendo da parte il ${pct(tasso.dodiciMesi)} delle entrate e non ci sono spese fuori dal solito. Continuate così.` : "Nessun segnale da tenere d'occhio per ora." });
  }
  return out;
}
