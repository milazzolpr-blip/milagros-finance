/** Piccola vibrazione di conferma (solo dove il telefono la supporta; altrove non fa nulla). */
export function vibra(ms = 12) {
  try { if (navigator.vibrate) navigator.vibrate(ms); } catch { /* niente */ }
}
