// Formattazione degli importi "a pezzi": la parte intera grande, i centesimi più piccoli.

/**
 * 12400.5 → { segno: "", intero: "12.400", decimali: ",50" }
 * segno: "auto" mette "−" sui negativi, "piu-meno" mette anche "+" sui positivi, "nessuno" lo toglie.
 * senzaZeri: se i centesimi sono ",00" non li mostra.
 */
export function partiImporto(n, { segno = "auto", senzaZeri = false } = {}) {
  const v = Number(n) || 0;
  const assoluto = Math.round(Math.abs(v) * 100) / 100;
  const testo = assoluto.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const [intero, cent] = testo.split(",");
  let s = "";
  if (segno !== "nessuno") {
    if (v < 0 && assoluto > 0) s = "−";
    else if (segno === "piu-meno" && assoluto > 0) s = "+";
  }
  return { segno: s, intero, decimali: senzaZeri && cent === "00" ? "" : `,${cent}` };
}

/** Curva di rallentamento per i numeri che scorrono: veloce all'inizio, morbida alla fine. */
export const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
