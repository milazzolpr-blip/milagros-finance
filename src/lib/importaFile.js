// Importazione universale di movimenti da un file (CSV o Excel) di qualunque banca o app.
// Funzioni pure (testabili): lettura delle righe, riconoscimento delle colonne, interpretazione
// di date e importi all'italiana o all'inglese, doppioni. La lettura dei file Excel è in leggiFile().

/** CSV → righe. Separatore indovinato (; , tab), virgolette rispettate. */
export function leggiCsv(testo) {
  const pulito = String(testo || "").replace(/^﻿/, "");
  const prime = pulito.split(/\r?\n/).slice(0, 10).join("\n");
  const conta = (c) => (prime.match(new RegExp(c === "\t" ? "\t" : `\\${c}`, "g")) || []).length;
  const sep = [";", ",", "\t"].sort((a, b) => conta(b) - conta(a))[0];
  const righe = [];
  let riga = [], campo = "", virgolette = false;
  for (let i = 0; i < pulito.length; i++) {
    const c = pulito[i];
    if (virgolette) {
      if (c === '"' && pulito[i + 1] === '"') { campo += '"'; i++; }
      else if (c === '"') virgolette = false;
      else campo += c;
    } else if (c === '"') virgolette = true;
    else if (c === sep) { riga.push(campo); campo = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && pulito[i + 1] === "\n") i++;
      riga.push(campo); righe.push(riga); riga = []; campo = "";
    } else campo += c;
  }
  if (campo || riga.length) { riga.push(campo); righe.push(riga); }
  return righe.map((r) => r.map((x) => x.trim())).filter((r) => r.some((x) => x !== ""));
}

const RUOLI = {
  data: /^(data( (operazione|contabile|movimento|registrazione))?|date|giorno|data op\.?)$/i,
  dataValuta: /valuta|value date/i,
  descrizione: /descrizion|causale|dettagl|operazione|description|esercente|merchant|beneficiari|controparte|voce|note|memo/i,
  importo: /^(importo|amount|ammontare|valore|importo \(?eur\)?|importo €|totale)$/i,
  uscita: /uscit|addebit|\bdare\b|debit|spes[ae]/i,
  entrata: /entrat|accredit|\bavere\b|credit|incass/i,
  categoria: /categori|category/i,
};

/** La riga di intestazione: la prima (tra le prime 20) con una colonna data e una di importo o uscite/entrate. */
export function trovaIntestazione(righe) {
  for (let i = 0; i < Math.min(20, righe.length); i++) {
    const r = righe[i].map((x) => String(x ?? "").trim());
    const haData = r.some((x) => RUOLI.data.test(x) || /^data/i.test(x));
    const haSoldi = r.some((x) => RUOLI.importo.test(x) || RUOLI.uscita.test(x) || RUOLI.entrata.test(x));
    if (haData && haSoldi) return i;
  }
  return -1;
}

/** Indice di ogni colonna utile, dai nomi dell'intestazione. -1 se non c'è. */
export function indovinaColonne(intestazione) {
  const h = intestazione.map((x) => String(x ?? "").trim());
  const trova = (re, escludi = []) => h.findIndex((x, i) => x && re.test(x) && !escludi.includes(i));
  let data = h.findIndex((x) => RUOLI.data.test(x));
  if (data < 0) data = h.findIndex((x) => /^data/i.test(x) && !RUOLI.dataValuta.test(x));
  if (data < 0) data = h.findIndex((x) => /^data/i.test(x));
  const importo = trova(RUOLI.importo);
  const uscita = importo >= 0 ? -1 : trova(RUOLI.uscita);
  const entrata = importo >= 0 ? -1 : trova(RUOLI.entrata, [uscita]);
  const categoria = trova(RUOLI.categoria);
  const descrizione = trova(RUOLI.descrizione, [data, importo, uscita, entrata, categoria]);
  return { data, descrizione, importo, uscita, entrata, categoria };
}

/** "1.234,56" · "-12,50" · "12.50" · "(12,50)" · "€ 3,20" · 12.5 → numero (con segno), o null. */
export function leggiImporto(v) {
  if (typeof v === "number") return Number.isFinite(v) ? Math.round(v * 100) / 100 : null;
  let s = String(v ?? "").trim();
  if (!s) return null;
  const negativo = /^\(.*\)$/.test(s) || /^-/.test(s) || /-$/.test(s);
  s = s.replace(/[^\d.,]/g, "");
  if (!s) return null;
  const ultimaVirgola = s.lastIndexOf(","), ultimoPunto = s.lastIndexOf(".");
  if (ultimaVirgola > ultimoPunto) s = s.replace(/\./g, "").replace(",", ".");
  else if (ultimoPunto > ultimaVirgola && ultimaVirgola >= 0) s = s.replace(/,/g, "");
  else if (ultimoPunto >= 0 && /\.\d{3}$/.test(s) && (s.match(/\./g) || []).length >= 1 && !/\.\d{1,2}$/.test(s)) s = s.replace(/\./g, "");
  const n = parseFloat(s);
  if (!Number.isFinite(n)) return null;
  return Math.round((negativo ? -n : n) * 100) / 100;
}

/** "31/12/2025" · "31-12-25" · "2025-12-31" · numero di serie di Excel · Date → "AAAA-MM-GG", o null. */
export function leggiData(v) {
  if (v instanceof Date && !isNaN(v)) return `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, "0")}-${String(v.getDate()).padStart(2, "0")}`;
  if (typeof v === "number" && v > 20000 && v < 80000) {
    const d = new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 86400000);
    return d.toISOString().slice(0, 10);
  }
  const s = String(v ?? "").trim();
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) return valida(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/);
  if (m) return valida(+m[3] < 100 ? 2000 + +m[3] : +m[3], +m[2], +m[1]);
  return null;
}
function valida(a, mm, g) {
  if (a < 1990 || a > 2100 || mm < 1 || mm > 12 || g < 1 || g > 31) return null;
  return `${a}-${String(mm).padStart(2, "0")}-${String(g).padStart(2, "0")}`;
}

const pulisciDescrizione = (s) => String(s ?? "")
  .replace(/\s+/g, " ")
  .replace(/^(pagamento (pos|carta|tramite pos)|pag\.? pos|acquisto pos|addebito (sdd|diretto)|bonifico (a vostro favore|in uscita)?|operazione carta)\s*[-:]?\s*/i, "")
  .trim()
  .slice(0, 80);

/**
 * Righe del file → movimenti. colonne: risultato di indovinaColonne (eventualmente corretto a mano).
 * Ogni movimento: { date, tipo, importo (positivo), voce, categoria (testo del file, se c'è) }.
 * Le righe senza data o senza importo vengono contate come scartate.
 */
export function interpretaRighe(righe, colonne) {
  const movimenti = [];
  let scartate = 0;
  righe.forEach((r) => {
    const date = leggiData(r[colonne.data]);
    let valore = null;
    if (colonne.importo >= 0) valore = leggiImporto(r[colonne.importo]);
    else {
      const u = colonne.uscita >= 0 ? leggiImporto(r[colonne.uscita]) : null;
      const e = colonne.entrata >= 0 ? leggiImporto(r[colonne.entrata]) : null;
      if (u) valore = -Math.abs(u);
      else if (e) valore = Math.abs(e);
    }
    if (!date || !valore) { scartate++; return; }
    movimenti.push({
      date,
      tipo: valore < 0 ? "uscita" : "entrata",
      importo: Math.abs(valore),
      voce: pulisciDescrizione(colonne.descrizione >= 0 ? r[colonne.descrizione] : "") || (valore < 0 ? "Spesa" : "Entrata"),
      categoria: colonne.categoria >= 0 ? String(r[colonne.categoria] ?? "").trim() : "",
    });
  });
  return { movimenti, scartate };
}

/** Chiave per riconoscere un movimento già presente: stessa data, stesso importo, stesso tipo. */
export const chiaveDoppione = (t) => `${t.date}|${t.tipo}|${Number(t.importo).toFixed(2)}`;

/** Segna come doppioni i movimenti già registrati (data, tipo e importo uguali), contando le ripetizioni. */
export function segnaDoppioni(movimenti, esistenti) {
  const disponibili = new Map();
  esistenti.forEach((t) => { const k = chiaveDoppione(t); disponibili.set(k, (disponibili.get(k) || 0) + 1); });
  return movimenti.map((m) => {
    const k = chiaveDoppione(m);
    const n = disponibili.get(k) || 0;
    if (n > 0) { disponibili.set(k, n - 1); return { ...m, doppione: true }; }
    return { ...m, doppione: false };
  });
}

/** Legge un file scelto dall'utente: righe della tabella (CSV, o primo foglio di un Excel). */
export async function leggiFile(file) {
  if (/\.csv$|\.txt$/i.test(file.name) || file.type === "text/csv") {
    const buf = await file.arrayBuffer();
    let testo = new TextDecoder("utf-8").decode(buf);
    if (testo.includes("�")) testo = new TextDecoder("windows-1252").decode(buf); // file di banca in vecchia codifica
    return leggiCsv(testo);
  }
  const XLSX = await import("xlsx");
  const wb = XLSX.read(await file.arrayBuffer(), { type: "array", cellDates: true });
  const foglio = wb.Sheets[wb.SheetNames[0]];
  return XLSX.utils.sheet_to_json(foglio, { header: 1, raw: true, defval: "" })
    .filter((r) => r.some((x) => String(x ?? "").trim() !== ""));
}
