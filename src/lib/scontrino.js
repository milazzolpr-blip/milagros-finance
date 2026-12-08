// Lettura di uno scontrino: dal testo riconosciuto nella foto ricava totale, data e negozio.
// Funzioni pure (testabili); il riconoscimento del testo vero e proprio è in leggiFotoScontrino().

const IMPORTO = /(\d{1,4}(?:[.\s]\d{3})*[.,]\d{2})(?!\d)/g;
const aNumero = (s) => {
  const pulito = s.replace(/\s/g, "");
  // "1.234,56" → 1234.56 ; "12,50" → 12.5 ; "12.50" → 12.5
  const n = /,\d{2}$/.test(pulito) ? pulito.replace(/\./g, "").replace(",", ".") : pulito.replace(/,/g, "");
  return Math.round(parseFloat(n) * 100) / 100;
};

/** Il totale pagato: la riga "TOTALE" (non subtotale), poi "importo pagato", altrimenti l'importo più alto. */
export function trovaTotale(testo) {
  const righe = String(testo || "").split(/\r?\n/).map((r) => r.trim()).filter(Boolean);
  const cerca = (re) => {
    for (const r of righe) {
      if (!re.test(r) || /sub\s*-?\s*total|totale\s+iva|iva\s+totale|resto|sconto/i.test(r)) continue;
      const importi = [...r.matchAll(IMPORTO)].map((m) => aNumero(m[1]));
      if (importi.length) return importi[importi.length - 1];
    }
    return null;
  };
  return cerca(/\btotale\s+(complessivo|euro|eur|€)/i)
    ?? cerca(/\btotale\b/i)
    ?? cerca(/importo\s+pagato|pagamento\s+elettronico|da\s+pagare|\btotal\b/i)
    ?? (() => {
      const tutti = righe.flatMap((r) => [...r.matchAll(IMPORTO)].map((m) => aNumero(m[1]))).filter((n) => n > 0 && n < 10000);
      return tutti.length ? Math.max(...tutti) : null;
    })();
}

/** La data dello scontrino (gg/mm/aaaa, gg-mm-aa, gg.mm.aaaa) in formato "AAAA-MM-GG", o null. */
export function trovaData(testo, oggi = null) {
  const m = String(testo || "").match(/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})\b/);
  if (!m) return null;
  const g = Number(m[1]), mm = Number(m[2]);
  let a = Number(m[3]);
  if (a < 100) a += 2000;
  if (g < 1 || g > 31 || mm < 1 || mm > 12 || a < 2000) return null;
  const iso = `${a}-${String(mm).padStart(2, "0")}-${String(g).padStart(2, "0")}`;
  if (oggi && iso > oggi) return null; // una data futura è quasi certamente una lettura sbagliata
  return iso;
}

/** Il nome del negozio: la prima riga "parlante" in alto (niente numeri di telefono, P.IVA, indirizzi). */
export function trovaNegozio(testo) {
  const righe = String(testo || "").split(/\r?\n/).map((r) => r.trim()).filter(Boolean).slice(0, 6);
  for (const r of righe) {
    if (/p\.?\s*iva|c\.?f\.|tel|via |viale|piazza|corso|documento|commerciale|scontrino|www\.|@/i.test(r)) continue;
    const lettere = (r.match(/[a-zà-ù]/gi) || []).length;
    if (lettere < 3 || lettere / r.length < 0.6) continue;
    const pulito = r.replace(/[^a-zà-ù0-9 '&.-]/gi, "").replace(/\b(s\.?\s?p\.?\s?a|s\.?\s?r\.?\s?l|s\.?\s?n\.?\s?c|s\.?\s?a\.?\s?s)\b\.?/gi, "").replace(/\s+/g, " ").trim();
    if (pulito.length < 3) continue;
    return pulito.toLowerCase().replace(/(^|\s|')([a-zà-ù])/g, (_, s, c) => s + c.toUpperCase()).slice(0, 40);
  }
  return null;
}

export function interpretaScontrino(testo, oggi = null) {
  return { importo: trovaTotale(testo), data: trovaData(testo, oggi), negozio: trovaNegozio(testo) };
}

/**
 * Riconosce il testo nella foto (sul telefono, nessun servizio esterno: scarica solo il modello
 * dell'italiano la prima volta) e lo interpreta. onAvanzamento(0..1) per mostrare a che punto è.
 */
export async function leggiFotoScontrino(file, { oggi, onAvanzamento } = {}) {
  const { createWorker } = await import("tesseract.js");
  const worker = await createWorker("ita", 1, {
    logger: (m) => { if (m.status === "recognizing text" && onAvanzamento) onAvanzamento(m.progress); },
  });
  try {
    const { data } = await worker.recognize(file);
    return { ...interpretaScontrino(data.text, oggi), testo: data.text };
  } finally {
    await worker.terminate();
  }
}
