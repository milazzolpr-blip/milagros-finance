// Helper per le date "di calendario" (YYYY-MM-DD) sempre in fuso orario LOCALE.
//
// Regola d'oro: per ottenere una data non usare mai `toISOString()`. Converte in UTC
// e in Italia, tra mezzanotte e l'1-2 di notte, restituisce il giorno prima.
// Le funzioni qui sotto lavorano su stringhe ISO o su Date locali, mai su UTC.

const pad = (n) => String(n).padStart(2, "0");

/** Date locale -> "YYYY-MM-DD" */
export function toISODate(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** "YYYY-MM-DD" -> Date a mezzanotte locale */
export function parseISODate(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/** Oggi in fuso locale, "YYYY-MM-DD". `now` è iniettabile per i test. */
export function todayLocal(now = new Date()) {
  return toISODate(now);
}

/** Mese corrente in fuso locale, "YYYY-MM". */
export function currentMonthLocal(now = new Date()) {
  return toISODate(now).slice(0, 7);
}

/** Giorni nel mese (month 1-12). */
export function daysInMonth(year, month) {
  return new Date(year, month, 0).getDate();
}

/** Somma n giorni di calendario a una data ISO (corretto anche col cambio ora legale). */
export function addDaysISO(iso, n) {
  const d = parseISODate(iso);
  d.setDate(d.getDate() + n);
  return toISODate(d);
}

/** Somma n mesi a un mese "YYYY-MM" (n può essere negativo). */
export function addMonthsToMonth(mese, n) {
  const [y, m] = mese.split("-").map(Number);
  const totale = y * 12 + (m - 1) + n;
  return `${Math.floor(totale / 12)}-${pad((totale % 12) + 1)}`;
}

/** Data ISO dato anno, mese (1-12) e giorno, con il giorno limitato alla fine del mese (31 -> 28/29/30). */
export function clampedDate(year, month, day) {
  return `${year}-${pad(month)}-${pad(Math.min(day, daysInMonth(year, month)))}`;
}

/** Tutte le date da `from` a `to` incluse (ISO). */
export function dateRange(from, to) {
  const out = [];
  for (let d = from; d <= to; d = addDaysISO(d, 1)) out.push(d);
  return out;
}

const MESI_BREVI = ["gen", "feb", "mar", "apr", "mag", "giu", "lug", "ago", "set", "ott", "nov", "dic"];

/** Data leggibile e corta: "Oggi", "Ieri", "27 nov" (con l'anno solo se diverso da quello corrente). */
export function dataBreve(iso, oggi = todayLocal()) {
  if (!iso) return "";
  if (iso === oggi) return "Oggi";
  if (iso === addDaysISO(oggi, -1)) return "Ieri";
  if (iso === addDaysISO(oggi, 1)) return "Domani";
  const [y, m, d] = iso.split("-").map(Number);
  const base = `${d} ${MESI_BREVI[m - 1]}`;
  return y === Number(oggi.slice(0, 4)) ? base : `${base} ${y}`;
}
