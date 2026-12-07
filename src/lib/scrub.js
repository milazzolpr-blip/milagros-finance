// Grafici da toccare: da una posizione del dito all'elemento del grafico sotto di esso.

/**
 * x: posizione orizzontale dentro il grafico (px), larghezza: larghezza del grafico, n: quanti elementi.
 * "barre": colonne affiancate di uguale larghezza. "punti": punti di una linea, dal bordo sinistro al destro.
 */
export function indiceDaPosizione(x, larghezza, n, modo = "barre") {
  if (!n || larghezza <= 0) return null;
  const r = Math.max(0, Math.min(1, x / larghezza));
  const i = modo === "punti" ? Math.round(r * (n - 1)) : Math.floor(r * n);
  return Math.max(0, Math.min(n - 1, i));
}
