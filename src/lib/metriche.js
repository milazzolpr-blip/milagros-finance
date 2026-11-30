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

/** Spesa media per giorno della settimana negli ultimi `giorni` giorni (0 = domenica). */
export function abitudiniSettimana(tutte, oggi, giorni = 91) {
  const fine = new Date(oggi + "T00:00:00");
  const inizio = new Date(fine); inizio.setDate(inizio.getDate() - giorni + 1);
  const conteggio = Array(7).fill(0);
  for (let d = new Date(inizio); d <= fine; d.setDate(d.getDate() + 1)) conteggio[d.getDay()]++;
  const da = `${inizio.getFullYear()}-${String(inizio.getMonth() + 1).padStart(2, "0")}-${String(inizio.getDate()).padStart(2, "0")}`;
  const tot = Array(7).fill(0);
  uscite(tutte).filter((t) => t.date >= da && t.date <= oggi).forEach((t) => { tot[new Date(t.date + "T00:00:00").getDay()] += Number(t.importo); });
  const media = tot.map((v, i) => (conteggio[i] ? v / conteggio[i] : 0));
  const weekend = (media[0] + media[6]) / 2;
  const feriali = (media[1] + media[2] + media[3] + media[4] + media[5]) / 5;
  return { media, weekend, feriali, rapporto: feriali > 0 ? weekend / feriali : null };
}

/** Mese corrente (proiettato a fine mese) contro lo stesso mese dell'anno scorso. */
export function confrontoAnnoScorso(tutte, oggi) {
  const mese = oggi.slice(0, 7);
  const annoScorso = `${Number(mese.slice(0, 4)) - 1}${mese.slice(4)}`;
  const prima = totaliMese(tutte, annoScorso);
  if (prima.uscite <= 0) return null;
  const p = proiezioneMese(tutte, oggi);
  return { mese: annoScorso, usciteAnnoScorso: prima.uscite, previsto: p.previsto, variazione: (p.previsto - prima.uscite) / prima.uscite };
}

/** Categorie in calo rispetto al solito (feedback positivo), stesso metodo delle anomalie. */
export function categorieInCalo(tutte, oggi, { soglia = 0.3, minimo = 30 } = {}) {
  const mese = oggi.slice(0, 7);
  const giorno = Number(oggi.slice(8, 10));
  if (giorno < 20) return []; // a inizio mese il "calo" è solo spesa non ancora fatta
  const mesi = mesiConDati(tutte, mesiCompleti(oggi, 3));
  if (!mesi.length) return [];
  const perCat = (tx) => uscite(tx).reduce((acc, t) => { const k = t.macro_categoria || "Senza categoria"; acc[k] = (acc[k] || 0) + Number(t.importo); return acc; }, {});
  const ora = perCat(tutte.filter((t) => t.mese === mese));
  const prima = perCat(tutte.filter((t) => mesi.includes(t.mese) && Number(t.date.slice(8, 10)) <= giorno));
  return Object.entries(prima)
    .map(([cat, v]) => ({ categoria: cat, atteso: v / mesi.length, speso: ora[cat] || 0 }))
    .map((x) => ({ ...x, risparmio: x.atteso - x.speso }))
    .filter((x) => x.risparmio >= minimo && x.risparmio / x.atteso >= soglia)
    .sort((a, b) => b.risparmio - a.risparmio)
    .slice(0, 2);
}

/** Budget di categoria che stanno per finire (≥ 85% con ancora giorni davanti). */
export function budgetARischio(budgets, tutte, oggi) {
  const mese = oggi.slice(0, 7);
  const [a, m] = mese.split("-").map(Number);
  const giorniRimasti = daysInMonth(a, m) - Number(oggi.slice(8, 10));
  return Object.entries(budgets || {})
    .map(([macro, b]) => {
      const speso = somma(uscite(tutte.filter((t) => t.mese === mese && t.macro_categoria === macro)));
      return { macro, limit: b.limit, speso, pct: b.limit > 0 ? speso / b.limit : 0, giorniRimasti };
    })
    .filter((x) => x.limit > 0 && x.pct >= 0.85)
    .sort((a, b) => b.pct - a.pct);
}

const euro0 = (n) => `${Math.round(n).toLocaleString("it-IT")} €`;
const pct = (n) => `${Math.round(n * 100)}%`;
const GIORNI = ["domenica", "lunedì", "martedì", "mercoledì", "giovedì", "venerdì", "sabato"];

/**
 * Suggerimenti concreti, in ordine di urgenza. Ognuno ha:
 * - id stabile (per poterlo nascondere), tono (allarme / attenzione / info / ok), titolo, testo
 * - azione facoltativa { label, to } per andare dove si può intervenire
 */
export function suggerimenti({ tasso, regola, fondo, proiezione, anomalie, piccole, fissi, mediaEntrate, settimana, annoScorso, inCalo, budgetRischio, scadenzeSettimana }) {
  const out = [];
  const add = (x) => out.push(x);

  if (proiezione && proiezione.saldoPrevisto < 0) {
    add({ id: "rosso", tono: "allarme", titolo: "Mese in rosso", testo: `A questo ritmo il mese chiude a ${euro0(proiezione.saldoPrevisto)}. Per pareggiare servirebbero circa ${euro0(-proiezione.saldoPrevisto / Math.max(1, proiezione.giorniRimanenti))} in meno al giorno fino a fine mese.`, azione: { label: "Vedi il mese", to: "/app/finanza/mesi" } });
  } else if (proiezione?.scostamento != null && proiezione.scostamento > 0.15) {
    add({ id: "sopra-media", tono: "attenzione", titolo: "Più spese del solito", testo: `Questo mese state spendendo il ${pct(proiezione.scostamento)} in più della vostra media: a fine mese circa ${euro0(proiezione.previsto)} contro ${euro0(proiezione.mediaUscite)}.`, azione: { label: "Vedi il mese", to: "/app/finanza/mesi" } });
  }
  (budgetRischio || []).slice(0, 2).forEach((b) => add({
    id: `budget-${b.macro}`, tono: b.pct >= 1 ? "allarme" : "attenzione",
    titolo: b.pct >= 1 ? `Budget ${b.macro} superato` : `Budget ${b.macro} quasi finito`,
    testo: b.pct >= 1 ? `Speso ${euro0(b.speso)} su ${euro0(b.limit)}. Se è una spesa straordinaria va bene; se succede spesso, conviene alzare il limite per renderlo realistico.`
      : `Usato il ${pct(b.pct)} (${euro0(b.speso)} su ${euro0(b.limit)}) con ancora ${b.giorniRimasti} giorni: restano ${euro0(b.limit - b.speso)}, circa ${euro0((b.limit - b.speso) / Math.max(1, b.giorniRimasti))} al giorno.`,
    azione: { label: "Gestisci budget", to: "/app/finanza/categorie" },
  }));
  if (scadenzeSettimana && scadenzeSettimana.totale > 0) {
    add({ id: "scadenze-7", tono: "info", titolo: `${euro0(scadenzeSettimana.totale)} in scadenza`, testo: `Nei prossimi 7 giorni ci sono ${scadenzeSettimana.numero} ${scadenzeSettimana.numero === 1 ? "pagamento" : "pagamenti"} da fare. Tenetene conto prima di spese non necessarie.`, azione: { label: "Scadenze", to: "/app/scadenze" } });
  }
  if (anomalie?.length) {
    const a = anomalie[0];
    add({ id: `anomalia-${a.categoria}`, tono: "attenzione", titolo: `${a.categoria} in aumento`, testo: `Finora ${euro0(a.speso)}, di solito a questo punto del mese ${euro0(a.atteso)}. Tenerla d'occhio vale ${euro0(a.differenza)} questo mese.`, azione: { label: "Cerca le spese", to: "/app/finanza/mesi" } });
  }
  if (tasso?.dodiciMesi != null && tasso.dodiciMesi < 0.1) {
    const obiettivo = mediaEntrate ? mediaEntrate * (0.1 - tasso.dodiciMesi) : null;
    add({ id: "risparmio-basso", tono: tasso.dodiciMesi < 0 ? "allarme" : "attenzione", titolo: "Risparmio basso", testo: `Nell'ultimo anno avete messo da parte il ${pct(tasso.dodiciMesi)} delle entrate. Arrivare al 10%${obiettivo ? ` vuol dire circa ${euro0(obiettivo)} in meno di spese al mese` : ""}; l'obiettivo consigliato è il 20%.` });
  } else if (tasso?.dodiciMesi != null && tasso.dodiciMesi < 0.2 && mediaEntrate) {
    add({ id: "verso-20", tono: "info", titolo: `Dal ${pct(tasso.dodiciMesi)} al 20%`, testo: `Risparmiate già bene. Per arrivare al 20% consigliato mancano circa ${euro0(mediaEntrate * (0.2 - tasso.dodiciMesi))} al mese: un trucco è spostarli in un obiettivo di risparmio appena arriva lo stipendio.`, azione: { label: "Obiettivi", to: "/app/risparmi" } });
  }
  if (fondo != null && fondo < 3) {
    add({ id: "cuscinetto", tono: fondo < 1 ? "allarme" : "attenzione", titolo: "Cuscinetto corto", testo: `I soldi messi da parte coprono ${fondo.toFixed(1).replace(".", ",")} mesi di spese. Di solito si consiglia di arrivare a 3-6 mesi, per imprevisti come una spesa medica o la macchina.`, azione: { label: "Obiettivi", to: "/app/risparmi" } });
  }
  if (regola && regola.necessita > 0.55) {
    add({ id: "necessita", tono: "info", titolo: `Necessità al ${pct(regola.necessita)}`, testo: `Casa, spesa, auto e salute assorbono più della metà delle entrate (riferimento 50%). Le leve più efficaci di solito sono le bollette (cambio fornitore), l'assicurazione auto e la spesa con lista e marchi del distributore.` });
  }
  if (regola && regola.desideri > 0.35) {
    add({ id: "desideri", tono: "attenzione", titolo: "Desideri sopra il 30%", testo: `Svago, ristoranti, viaggi e simili pesano il ${pct(regola.desideri)} delle entrate. Riportarli al 30% libera circa ${euro0((regola.desideri - 0.3) * (mediaEntrate || 0))} al mese.` });
  }
  if (annoScorso && Math.abs(annoScorso.variazione) >= 0.15) {
    const su = annoScorso.variazione > 0;
    add({ id: "anno-scorso", tono: su ? "attenzione" : "ok", titolo: su ? `+${pct(annoScorso.variazione)} sull'anno scorso` : `${pct(annoScorso.variazione)} sull'anno scorso`, testo: `Lo stesso mese dell'anno scorso avevate speso ${euro0(annoScorso.usciteAnnoScorso)}; quest'anno la previsione è ${euro0(annoScorso.previsto)}.${su ? " Parte può essere inflazione, ma conviene capire quali categorie sono cresciute." : ""}`, azione: { label: "Storico", to: "/app/finanza/storico" } });
  }
  (piccole || []).slice(0, 2).forEach((p) => add({ id: `piccole-${p.nome}`, tono: "info", titolo: `${p.nome}: ${euro0(p.allAnno)} l'anno`, testo: `${p.volte} volte negli ultimi 3 mesi, ${euro0(p.media)} ciascuna. Sono piccole cifre, ma in un anno fanno ${euro0(p.allAnno)}: dimezzarle vale ${euro0(p.allAnno / 2)}.` }));
  if (settimana?.rapporto != null && settimana.rapporto > 1.6) {
    const top = settimana.media.indexOf(Math.max(...settimana.media));
    add({ id: "weekend", tono: "info", titolo: "Il weekend costa di più", testo: `Nel fine settimana spendete in media ${euro0(settimana.weekend)} al giorno, contro ${euro0(settimana.feriali)} nei giorni feriali. Il giorno più caro è il ${GIORNI[top]}: pianificare in anticipo (spesa fatta, uscite decise) aiuta.` });
  }
  if (fissi && mediaEntrate && fissi.totale / mediaEntrate > 0.5) {
    add({ id: "fissi", tono: "attenzione", titolo: "Spese fisse alte", testo: `Abbonamenti e scadenze ricorrenti valgono il ${pct(fissi.totale / mediaEntrate)} delle entrate. Rivedere i contratti più cari (${fissi.voci.slice(0, 2).map((v) => v.nome).join(", ")}) è il risparmio più facile da mantenere.`, azione: { label: "Ricorrenti", to: "/app/finanza/categorie" } });
  }
  if (fissi && fissi.voci.length === 0) {
    add({ id: "fissi-vuote", tono: "info", titolo: "Registrate le spese fisse", testo: "Affitto, bollette, abbonamenti, rate: inseriti come spese ricorrenti si registrano da soli ogni mese, e qui potrete vedere quanto pesano.", azione: { label: "Aggiungi", to: "/app/finanza/categorie" } });
  }
  (inCalo || []).slice(0, 1).forEach((c) => add({ id: `calo-${c.categoria}`, tono: "ok", titolo: `${c.categoria}: ${euro0(c.risparmio)} in meno`, testo: `Rispetto al solito questo mese su ${c.categoria} avete speso ${euro0(c.speso)} invece di ${euro0(c.atteso)}. Ottimo: se lo spostate subito in un obiettivo, il risparmio diventa vero.`, azione: { label: "Obiettivi", to: "/app/risparmi" } }));

  if (!out.some((x) => x.tono === "allarme" || x.tono === "attenzione")) {
    add({ id: "ok", tono: "ok", titolo: "Tutto in ordine", testo: tasso?.dodiciMesi != null ? `State mettendo da parte il ${pct(tasso.dodiciMesi)} delle entrate e non ci sono spese fuori dal solito. Continuate così.` : "Nessun segnale da tenere d'occhio per ora." });
  }
  const ordine = { allarme: 0, attenzione: 1, info: 2, ok: 3 };
  return out.sort((a, b) => ordine[a.tono] - ordine[b.tono]);
}
