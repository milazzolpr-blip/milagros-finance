// Analisi di lungo periodo per lo Storico (funzioni pure, testabili).

const num = (t) => Number(t.importo);
const isU = (t) => t.tipo === "uscita";
const isE = (t) => t.tipo === "entrata";

/** Riepilogo per anno: entrate, uscite, saldo, tasso di risparmio, mese migliore e peggiore. */
export function perAnno(tutte) {
  const anni = {};
  tutte.forEach((t) => {
    const a = t.date.slice(0, 4);
    const r = (anni[a] = anni[a] || { anno: a, entrate: 0, uscite: 0, mesi: {} });
    const m = (r.mesi[t.mese] = r.mesi[t.mese] || { mese: t.mese, entrate: 0, uscite: 0 });
    if (isE(t)) { r.entrate += num(t); m.entrate += num(t); } else { r.uscite += num(t); m.uscite += num(t); }
  });
  return Object.values(anni).sort((a, b) => (a.anno < b.anno ? 1 : -1)).map((r) => {
    const mesi = Object.values(r.mesi).map((m) => ({ ...m, saldo: m.entrate - m.uscite }));
    const ord = mesi.slice().sort((a, b) => b.saldo - a.saldo);
    return {
      anno: r.anno, entrate: r.entrate, uscite: r.uscite, saldo: r.entrate - r.uscite,
      tasso: r.entrate > 0 ? (r.entrate - r.uscite) / r.entrate : null,
      mesi: mesi.length, migliore: ord[0] || null, peggiore: ord[ord.length - 1] || null,
      mediaUsciteMese: mesi.length ? r.uscite / mesi.length : 0,
    };
  });
}

/** Da inizio anno a oggi, confrontato con lo stesso periodo dell'anno prima. */
export function annoSuAnno(tutte, oggi) {
  const anno = oggi.slice(0, 4);
  const prec = String(Number(anno) - 1);
  const fino = oggi.slice(5); // "MM-DD"
  const nel = (y) => tutte.filter((t) => t.date.slice(0, 4) === y && t.date.slice(5) <= fino);
  const ora = nel(anno), prima = nel(prec);
  if (!prima.length) return null;
  const tot = (tx, f) => tx.filter(f).reduce((s, t) => s + num(t), 0);
  const perCat = (tx) => tx.filter(isU).reduce((m, t) => { const k = t.macro_categoria || "Senza categoria"; m[k] = (m[k] || 0) + num(t); return m; }, {});
  const cOra = perCat(ora), cPrima = perCat(prima);
  const categorie = [...new Set([...Object.keys(cOra), ...Object.keys(cPrima)])]
    .map((k) => ({ categoria: k, ora: cOra[k] || 0, prima: cPrima[k] || 0, delta: (cOra[k] || 0) - (cPrima[k] || 0) }))
    .filter((x) => Math.abs(x.delta) >= 50)
    .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
  return {
    anno, prec,
    entrate: tot(ora, isE), entratePrima: tot(prima, isE),
    uscite: tot(ora, isU), uscitePrima: tot(prima, isU),
    categorie,
  };
}

/** Andamento mensile di ogni categoria negli ultimi `n` mesi (per le mini-tendenze). */
export function tendenzeCategorie(tutte, mesi, top = 8) {
  const set = new Set(mesi);
  const per = {};
  tutte.filter((t) => isU(t) && set.has(t.mese)).forEach((t) => {
    const k = t.macro_categoria || "Senza categoria";
    per[k] = per[k] || Object.fromEntries(mesi.map((m) => [m, 0]));
    per[k][t.mese] += num(t);
  });
  return Object.entries(per)
    .map(([categoria, byM]) => {
      const serie = mesi.map((m) => byM[m]);
      const totale = serie.reduce((s, v) => s + v, 0);
      const meta = Math.floor(serie.length / 2);
      const primaMeta = serie.slice(0, meta).reduce((s, v) => s + v, 0) / Math.max(1, meta);
      const secondaMeta = serie.slice(meta).reduce((s, v) => s + v, 0) / Math.max(1, serie.length - meta);
      return { categoria, serie, totale, media: totale / serie.length, tendenza: primaMeta > 0 ? (secondaMeta - primaMeta) / primaMeta : null };
    })
    .sort((a, b) => b.totale - a.totale)
    .slice(0, top);
}

/** Le voci (negozi, abitudini) più frequenti: quante volte, quanto in tutto, quanto ogni volta. */
export function vociFrequenti(tutte, top = 6) {
  const g = {};
  tutte.filter(isU).forEach((t) => {
    const k = (t.voce || "").trim();
    if (!k) return;
    const key = k.toLowerCase();
    g[key] = g[key] || { voce: k, volte: 0, totale: 0 };
    g[key].volte++;
    g[key].totale += num(t);
  });
  return Object.values(g).filter((x) => x.volte >= 3).sort((a, b) => b.volte - a.volte).slice(0, top).map((x) => ({ ...x, media: x.totale / x.volte }));
}

/** Record: mese migliore e peggiore di sempre, spesa più grande, giorno più caro. */
export function record(tutte) {
  const mesi = {};
  const giorni = {};
  let piuGrande = null;
  tutte.forEach((t) => {
    const m = (mesi[t.mese] = mesi[t.mese] || { mese: t.mese, saldo: 0, uscite: 0, n: 0 });
    m.saldo += isE(t) ? num(t) : -num(t);
    m.n++;
    if (isU(t)) {
      m.uscite += num(t);
      giorni[t.date] = (giorni[t.date] || 0) + num(t);
      if (!piuGrande || num(t) > num(piuGrande)) piuGrande = t;
    }
  });
  const lista = Object.values(mesi);
  const byS = lista.slice().sort((a, b) => b.saldo - a.saldo);
  const giorno = Object.entries(giorni).sort((a, b) => b[1] - a[1])[0];
  return {
    meseMigliore: byS[0] || null,
    mesePeggiore: byS[byS.length - 1] || null,
    meseSpesePiuAlte: lista.slice().sort((a, b) => b.uscite - a.uscite)[0] || null,
    meseConPiuMovimenti: lista.slice().sort((a, b) => b.n - a.n)[0] || null,
    spesaPiuGrande: piuGrande,
    giornoPiuCaro: giorno ? { date: giorno[0], totale: giorno[1] } : null,
  };
}

/** Saldo progressivo mese per mese (la "curva della ricchezza" di casa). */
export function saldoProgressivo(tutte) {
  const per = {};
  tutte.forEach((t) => { per[t.mese] = (per[t.mese] || 0) + (isE(t) ? num(t) : -num(t)); });
  let corsa = 0;
  return Object.keys(per).sort().map((mese) => { corsa += per[mese]; return { mese, netto: per[mese], cumulativo: corsa }; });
}
