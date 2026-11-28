import { daysInMonth } from "./date";

const somma = (tx) => tx.reduce((s, t) => s + Number(t.importo), 0);

function perCategoria(uscite) {
  const map = {};
  uscite.forEach((t) => {
    const k = t.macro_categoria || "Senza categoria";
    map[k] = (map[k] || 0) + Number(t.importo);
  });
  return map;
}

/**
 * Calcola il riepilogo di un mese confrontato col mese precedente. Funzione pura.
 *
 * @param mese      "YYYY-MM"
 * @param tx        transazioni del mese
 * @param txPrec    transazioni del mese precedente
 * @param limiti    { [macro]: limite mensile } (solo categorie con budget)
 * @param members   [{ id, display_name, colore }]
 * @param oggi      "YYYY-MM-DD", per capire se il mese è ancora in corso
 */
export function calcolaRiepilogo({ mese, tx, txPrec, limiti = {}, members = [], oggi }) {
  const uscite = tx.filter((t) => t.tipo === "uscita");
  const entrateTx = tx.filter((t) => t.tipo === "entrata");
  const uscitePrec = txPrec.filter((t) => t.tipo === "uscita");

  const entrate = somma(entrateTx);
  const speso = somma(uscite);
  const entratePrec = somma(txPrec.filter((t) => t.tipo === "entrata"));
  const spesoPrec = somma(uscitePrec);
  const risparmio = entrate - speso;
  const risparmioPrec = entratePrec - spesoPrec;

  const [anno, mm] = mese.split("-").map(Number);
  const giorniMese = daysInMonth(anno, mm);
  const inCorso = oggi && oggi.slice(0, 7) === mese;
  const giorniTrascorsi = inCorso ? Number(oggi.slice(8, 10)) : giorniMese;

  const cat = perCategoria(uscite);
  const catPrec = perCategoria(uscitePrec);
  const categorie = [...new Set([...Object.keys(cat), ...Object.keys(catPrec)])]
    .map((macro) => ({ macro, importo: cat[macro] || 0, prec: catPrec[macro] || 0, delta: (cat[macro] || 0) - (catPrec[macro] || 0) }))
    .sort((a, b) => b.importo - a.importo);

  // Variazioni sotto i 10 € sono rumore: non le mettiamo tra "in aumento/in calo".
  const SOGLIA_VARIAZIONE = 10;
  const inAumento = categorie.filter((c) => c.delta >= SOGLIA_VARIAZIONE).sort((a, b) => b.delta - a.delta).slice(0, 3);
  const inCalo = categorie.filter((c) => c.delta <= -SOGLIA_VARIAZIONE).sort((a, b) => a.delta - b.delta).slice(0, 3);

  const budget = Object.entries(limiti)
    .filter(([, limit]) => limit > 0)
    .map(([macro, limit]) => {
      const s = cat[macro] || 0;
      return { macro, speso: s, limit, pct: (s / limit) * 100, superato: s > limit };
    })
    .sort((a, b) => b.pct - a.pct);

  const perPersona = members
    .map((m) => {
      const mtx = tx.filter((t) => t.member_id === m.id);
      return {
        id: m.id, nome: m.display_name, colore: m.colore,
        speso: somma(mtx.filter((t) => t.tipo === "uscita")),
        entrate: somma(mtx.filter((t) => t.tipo === "entrata")),
      };
    })
    .filter((p) => p.speso > 0 || p.entrate > 0)
    .sort((a, b) => b.speso - a.speso);

  const spesaPiuGrande = uscite.reduce((max, t) => (!max || Number(t.importo) > Number(max.importo) ? t : max), null);

  return {
    mese, inCorso, giorniMese, giorniTrascorsi,
    entrate, speso, risparmio,
    tassoRisparmio: entrate > 0 ? (risparmio / entrate) * 100 : null,
    entratePrec, spesoPrec, risparmioPrec,
    deltaSpeso: spesoPrec > 0 ? ((speso - spesoPrec) / spesoPrec) * 100 : null,
    mediaGiornaliera: giorniTrascorsi > 0 ? speso / giorniTrascorsi : 0,
    numTransazioni: tx.length,
    categorie, inAumento, inCalo, budget, perPersona, spesaPiuGrande,
  };
}

/** Il mese da proporre: nei primi 10 giorni quello appena chiuso, poi quello in corso. */
export function meseDaProporre(oggi) {
  const [a, m, g] = oggi.split("-").map(Number);
  if (g > 10) return oggi.slice(0, 7);
  const totale = a * 12 + (m - 1) - 1;
  return `${Math.floor(totale / 12)}-${String((totale % 12) + 1).padStart(2, "0")}`;
}
