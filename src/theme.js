// Colori dell'app: tutti variabili CSS definite in index.css (tema Orbita scuro/chiaro).
// Per una versione trasparente di un colore usa tint(colore, 0.15), che funziona sia con
// variabili sia con colori esadecimali (es. il colore di un membro).
export const C = {
  bg: "var(--bg)",
  panel: "var(--panel)",
  panel2: "var(--panel2)",
  border: "var(--border-c)",
  text: "var(--text-c)",
  muted: "var(--muted-c)",
  purple: "var(--accent)", // colore principale (nome storico: ora è l'arancio solare di Orbita)
  purpleSoft: "var(--accent-soft)",
  onFill: "var(--on-fill)", // testo sopra un colore pieno (pulsanti attivi, pillole)
  green: "var(--c-green)",
  greenSoft: "var(--c-green-soft)",
  red: "var(--c-red)",
  redSoft: "var(--c-red-soft)",
  violet: "var(--c-violet)",
  blue: "var(--c-blue)",
  amber: "var(--c-amber)",
  fuchsia: "var(--c-fuchsia)",
  slate: "var(--c-slate)",
  orange: "var(--c-orange)",
  sky: "var(--c-sky)",
};

export function tint(colore, alpha) {
  return `color-mix(in srgb, ${colore} ${Math.round(alpha * 100)}%, transparent)`;
}

export function euro(n) {
  const sign = n < 0 ? "-" : "+";
  return sign + Math.abs(n).toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €";
}

export function euroPlain(n) {
  return Math.abs(n).toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €";
}

export function pct(n) {
  return (n >= 0 ? "+" : "") + n.toFixed(1) + "%";
}

// Le date stanno in lib/date.js; todayLocal resta esportato anche da qui per comodità.
export { todayLocal } from "./lib/date";

const NOMI_MESI = ["", "Gennaio", "Febbraio", "Marzo", "Aprile", "Maggio", "Giugno", "Luglio", "Agosto", "Settembre", "Ottobre", "Novembre", "Dicembre"];
export function meseLabelFull(mese) {
  // "2026-08" -> "Agosto 2026"
  const [anno, mm] = mese.split("-");
  return `${NOMI_MESI[parseInt(mm, 10)]} ${anno}`;
}

// Tema: applicato subito (localStorage, niente flash) e poi confermato/sincronizzato
// con la preferenza salvata su Supabase quando l'utente è noto.
export function hexToRgba(hex, alpha) {
  const h = hex.replace("#", "");
  const r = parseInt(h.substring(0, 2), 16);
  const g = parseInt(h.substring(2, 4), 16);
  const b = parseInt(h.substring(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}
// "automatico" segue il telefono (chiaro di giorno / scuro la sera, se impostato così).
const mqScuro = typeof window !== "undefined" && window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
let temaCorrente = null;
function temaEffettivo(tema) {
  if (tema === "automatico") return mqScuro && !mqScuro.matches ? "chiaro" : "scuro";
  return tema === "personalizzato" ? "scuro" : tema;
}
mqScuro?.addEventListener?.("change", () => { if (temaCorrente === "automatico") applyTheme("automatico"); });

export function applyTheme(tema, coloreCustom) {
  temaCorrente = tema;
  const effettivo = temaEffettivo(tema);
  document.documentElement.setAttribute("data-theme", effettivo);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", effettivo === "chiaro" ? "#F3F1FF" : "#15123A");
  if (tema === "personalizzato" && coloreCustom) {
    document.documentElement.style.setProperty("--accent", coloreCustom);
    document.documentElement.style.setProperty("--accent-soft", hexToRgba(coloreCustom, 0.14));
  } else {
    document.documentElement.style.removeProperty("--accent");
    document.documentElement.style.removeProperty("--accent-soft");
  }
  try {
    localStorage.setItem("milagros-tema", tema);
    if (coloreCustom) localStorage.setItem("milagros-accento", coloreCustom);
  } catch { /* storage non disponibile, pazienza */ }
}

// Dimensione del testo: vale su questo dispositivo. Ingrandisce tutta l'interfaccia in proporzione.
export const DIMENSIONI_TESTO = { normale: 1, grande: 1.12, "molto grande": 1.25 };
export function applyTextSize(dimensione) {
  const fattore = DIMENSIONI_TESTO[dimensione] || 1;
  const root = document.getElementById("root");
  if (root) root.style.zoom = fattore === 1 ? "" : String(fattore);
  try { localStorage.setItem("milagros-testo", dimensione); } catch { /* niente */ }
}
export function getTextSize() {
  try { return localStorage.getItem("milagros-testo") || "normale"; } catch { return "normale"; }
}

export function initThemeFromStorage() {
  try {
    const saved = localStorage.getItem("milagros-tema");
    const accento = localStorage.getItem("milagros-accento");
    if (saved) applyTheme(saved, accento);
    const testo = localStorage.getItem("milagros-testo");
    if (testo && testo !== "normale") applyTextSize(testo);
  } catch (e) { /* storage non disponibile, resta il tema di default */ }
}
