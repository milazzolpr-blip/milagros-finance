// Inserimento rapido: abitudini per voce e interpretazione della dettatura (funzioni pure).
import { addDaysISO } from "./date";

const mediana = (v) => {
  const s = v.slice().sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/**
 * Per ogni voce (es. "Bar"): categoria, metodo e persona dell'ultimo uso, importo tipico
 * (mediana degli ultimi 5) e quante volte compare. tx: ordinate dalla più recente.
 */
export function abitudiniVoci(tx) {
  const per = new Map();
  tx.forEach((t) => {
    const voce = (t.voce || "").trim();
    if (!voce) return;
    const k = voce.toLowerCase();
    if (!per.has(k)) per.set(k, { voce, tipo: t.tipo || "uscita", macro: t.macro_categoria || null, micro: t.micro_categoria || null, modalita: t.modalita || null, memberId: t.member_id || null, importi: [], volte: 0, ultima: t.date || null });
    const a = per.get(k);
    a.volte++;
    if (a.importi.length < 5 && t.importo != null) a.importi.push(Number(t.importo));
  });
  return Array.from(per.values()).map(({ importi, ...a }) => ({ ...a, importoTipico: importi.length ? Math.round(mediana(importi) * 100) / 100 : null }));
}

/** Le voci da proporre come scorciatoie: le più frequenti usate negli ultimi 60 giorni. */
export function scorciatoie(abitudini, oggi, n = 3) {
  const da = addDaysISO(oggi, -60);
  return abitudini.filter((a) => a.tipo === "uscita" && a.volte >= 3 && (!a.ultima || a.ultima >= da) && a.importoTipico)
    .sort((a, b) => b.volte - a.volte).slice(0, n);
}

const PAROLE_VUOTE = new Set(["ho", "abbiamo", "speso", "spesi", "pagato", "pagati", "pagata", "per", "al", "allo", "alla", "ai", "agli", "alle", "da", "dal", "dalla", "di", "del", "della", "in", "con", "il", "lo", "la", "i", "gli", "le", "un", "una", "uno", "euro", "€", "e", "centesimi", "oggi", "ieri", "ha"]);
const PAROLE_ENTRATA = /\b(entrata|incassat[oi]|ricevut[oi]|stipendio|rimborso)\b/i;

/**
 * "12 euro e 50 supermercato Luca" → { importo: 12.5, voce: "Supermercato", personaId, tipo, data }
 * membri: [{ id, display_name }]. Se una parola è il nome di un membro, diventa "chi ha pagato".
 */
export function interpretaDettatura(testo, membri = [], oggi = null) {
  let t = ` ${String(testo || "").toLowerCase().replace(/€/g, " euro ")} `;
  let importo = null;
  const m = t.match(/(\d+(?:[.,]\d{1,2})?)\s*(?:euro)?(?:\s+e\s+(\d{1,2})(?:\s*centesimi)?)?/);
  if (m) {
    importo = parseFloat(m[1].replace(",", "."));
    if (m[2] && !/[.,]/.test(m[1])) importo += Number(m[2]) / 100;
    importo = Math.round(importo * 100) / 100;
    t = t.replace(m[0], " ");
  }
  const tipo = PAROLE_ENTRATA.test(t) ? "entrata" : "uscita";
  let data = null;
  if (oggi && /\bieri\b/.test(t)) data = addDaysISO(oggi, -1);
  let personaId = null;
  const parole = t.split(/\s+/).filter(Boolean).filter((p) => {
    const membro = membri.find((x) => x.display_name && x.display_name.toLowerCase() === p);
    if (membro) { personaId = membro.id; return false; }
    return !PAROLE_VUOTE.has(p) && !(tipo === "entrata" && /^(entrata|incassat[oi]|ricevut[oi])$/.test(p));
  });
  const voce = parole.join(" ");
  return { importo, voce: voce ? voce[0].toUpperCase() + voce.slice(1) : "", personaId, tipo, data };
}

// ---------- Categoria proposta per parole ----------
const SENZA_ACCENTI = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "");
const PAROLE_NEUTRE = new Set(["della", "delle", "dello", "degli", "alla", "alle", "allo", "nella", "nelle", "con", "per", "spesa", "spese", "pagamento", "acquisto"]);
export function paroleDi(testo) {
  return SENZA_ACCENTI(String(testo || "").toLowerCase()).split(/[^a-z0-9]+/).filter((p) => p.length >= 4 && !PAROLE_NEUTRE.has(p) && !/^\d+$/.test(p));
}

/**
 * Per una voce mai usata prima, la categoria più probabile guardando le parole in comune con
 * le voci già usate (pesate per quante volte le avete usate). Es. "Farmacia comunale" → come "Farmacia".
 * Restituisce l'abitudine più simile ({ macro, micro, modalita, … }) o null se non c'è un vincitore chiaro.
 */
export function categoriaPerParole(voce, abitudini) {
  const parole = new Set(paroleDi(voce));
  if (!parole.size) return null;
  const punteggi = new Map(); // "macro|micro" → { punti, migliore }
  abitudini.forEach((a) => {
    if (!a.macro) return;
    const comuni = paroleDi(a.voce).filter((p) => parole.has(p)).length;
    if (!comuni) return;
    const k = `${a.macro}|${a.micro || ""}`;
    const prima = punteggi.get(k) || { punti: 0, migliore: a };
    const punti = prima.punti + comuni * Math.log2(1 + (a.volte || 1));
    punteggi.set(k, { punti, migliore: (a.volte || 0) > (prima.migliore.volte || 0) ? a : prima.migliore });
  });
  const ordinati = [...punteggi.values()].sort((x, y) => y.punti - x.punti);
  if (!ordinati.length) return null;
  // Serve un vincitore netto: se due categorie sono quasi pari, meglio non proporre nulla.
  if (ordinati[1] && ordinati[1].punti > ordinati[0].punti * 0.7) return null;
  return ordinati[0].migliore;
}
