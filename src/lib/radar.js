// Radar di abbonamenti e bollette (funzioni pure, testabili).
// Riconosce da solo le spese che tornano a intervalli regolari (ogni mese, due, tre, sei, dodici),
// ne stima il costo annuo, il prossimo addebito, gli aumenti di prezzo e quelle che si sono fermate.
// Il prezzo uguale non basta (un caffè con un amico costa sempre 2 €): conta la regolarità nel tempo.

const GIORNO = 86400000;
const giorni = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / GIORNO);
export const aggiungiGiorni = (iso, n) => new Date(Date.parse(iso) + n * GIORNO).toISOString().slice(0, 10);

const mediana = (v) => {
  if (!v.length) return 0;
  const s = v.slice().sort((a, b) => a - b), m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** "Disney +", "disney+", "DISNEY" → "disney". Toglie numeri, mesi e anni, così "Bolletta luce marzo 2026" = "bolletta luce". */
const MESI = /\b(gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre|gen|feb|mar|apr|mag|giu|lug|ago|set|ott|nov|dic)\b/g;
export function chiaveVoce(voce) {
  return String(voce || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(MESI, " ").replace(/[^a-z]+/g, " ").replace(/\s+/g, " ").trim();
}

// Le frequenze che hanno senso per abbonamenti e bollette (giorni tipici e tolleranza).
export const FREQUENZE = [
  { key: "mensile", nome: "ogni mese", giorni: 30.44, min: 25, max: 36 },
  { key: "bimestrale", nome: "ogni 2 mesi", giorni: 60.9, min: 52, max: 72 },
  { key: "trimestrale", nome: "ogni 3 mesi", giorni: 91.3, min: 80, max: 105 },
  { key: "semestrale", nome: "ogni 6 mesi", giorni: 182.6, min: 160, max: 205 },
  { key: "annuale", nome: "ogni anno", giorni: 365.25, min: 335, max: 395 },
];

const GRUPPI = [
  // Prima la casa: "ricarica acqua" è una spesa di casa, non un abbonamento.
  { key: "casa", nome: "Casa e bollette", re: /bollett|luce|gas\b|acqua|internet|fibra|telecom|tim\b|iliad|fastweb|condominio|affitto|mutuo|tari|rifiuti|assicura|casa/ },
  { key: "abbonamenti", nome: "Abbonamenti", re: /abbonament|streaming|netflix|disney|spotify|now\b|now tv|prime|audible|icloud|google one|youtube|dazn|sky|claude|chatgpt|tecnologia|software|app\b|palestra|ricaric|telefon|cellular|sim\b/ },
];
const gruppoDi = (testo) => (GRUPPI.find((g) => g.re.test(testo)) || { key: "altro", nome: "Altri ricorrenti" });

/**
 * I ricorrenti trovati nelle uscite. Ognuno:
 * { chiave, voce, categoria, gruppo, frequenza, importo, costoMensile, costoAnnuo, ultima, prossima,
 *   attivo, giorniDaUltima, aumento: { da, a, quando } | null, volte, movimenti }
 * Ordinati: attivi prima, poi per costo annuo.
 */
export function rilevaRicorrenti(tx, oggi) {
  const per = new Map();
  tx.forEach((t) => {
    if (t.tipo !== "uscita" || !t.date) return;
    const k = chiaveVoce(t.voce) || chiaveVoce(t.micro_categoria);
    if (!k) return;
    if (!per.has(k)) per.set(k, []);
    per.get(k).push(t);
  });

  const trovati = [];
  per.forEach((righe, chiave) => {
    if (righe.length < 3) return;
    const ord = righe.slice().sort((a, b) => a.date.localeCompare(b.date));
    // Più movimenti nello stesso giorno contano come uno solo.
    const date = [...new Set(ord.map((t) => t.date))];
    if (date.length < 3) return;
    const intervalli = date.slice(1).map((d, i) => giorni(date[i], d));
    const med = mediana(intervalli);
    const freq = FREQUENZE.find((f) => med >= f.min && med <= f.max);
    if (!freq) return;
    // Regolarità: almeno 2 intervalli su 3 vicini alla frequenza (un mese saltato è un intervallo doppio, tollerato).
    const regolari = intervalli.filter((g) => g >= freq.min && g <= freq.max || (g >= 2 * freq.min && g <= 2 * freq.max)).length;
    if (regolari / intervalli.length < 0.67) return;
    const importi = ord.map((t) => Number(t.importo));
    const recenti = importi.slice(-6);
    const media = recenti.reduce((s, x) => s + x, 0) / recenti.length;
    const cv = Math.sqrt(recenti.reduce((s, x) => s + (x - media) ** 2, 0) / recenti.length) / (media || 1);
    if (cv > 0.35) return; // importi troppo diversi: è un'abitudine, non un abbonamento

    const ultimaRiga = ord.at(-1);
    const importo = Number(ultimaRiga.importo);
    // Aumento: l'ultimo importo è più alto del precedente diverso (almeno 2% e 50 centesimi).
    let aumento = null;
    for (let i = ord.length - 2; i >= Math.max(0, ord.length - 7); i--) {
      const prima = Number(ord.at(i).importo);
      if (Math.abs(prima - importo) < 0.005) continue;
      if (importo > prima * 1.02 && importo - prima >= 0.5) aumento = { da: prima, a: importo, quando: ultimaRiga.date };
      break;
    }
    const giorniDaUltima = giorni(ultimaRiga.date, oggi);
    const attivo = giorniDaUltima <= freq.giorni * 1.6;
    const testo = `${chiaveVoce(ultimaRiga.voce)} ${String(ultimaRiga.macro_categoria || "").toLowerCase()} ${String(ultimaRiga.micro_categoria || "").toLowerCase()}`;
    const gruppo = gruppoDi(testo);
    let prossima = aggiungiGiorni(ultimaRiga.date, Math.round(freq.giorni));
    if (prossima < oggi && attivo) prossima = oggi; // in ritardo: atteso a giorni
    trovati.push({
      chiave, voce: ultimaRiga.voce, categoria: ultimaRiga.micro_categoria || ultimaRiga.macro_categoria || null,
      gruppo: gruppo.key, gruppoNome: gruppo.nome, frequenza: freq.key, frequenzaNome: freq.nome,
      importo, costoMensile: Math.round((importo * 30.44 / freq.giorni) * 100) / 100,
      costoAnnuo: Math.round((importo * 365.25 / freq.giorni) * 100) / 100,
      ultima: ultimaRiga.date, prossima: attivo ? prossima : null, attivo, giorniDaUltima, aumento, volte: ord.length,
      movimenti: ord.slice().reverse(),
    });
  });
  return trovati.sort((a, b) => (b.attivo - a.attivo) || (b.costoAnnuo - a.costoAnnuo));
}

/** Totali del radar: al mese e all'anno, solo attivi, con quanti sono aumentati e quanti rinnovano a breve. */
export function riepilogoRadar(ricorrenti, oggi, giorniAvviso = 7) {
  const attivi = ricorrenti.filter((r) => r.attivo);
  const entro = aggiungiGiorni(oggi, giorniAvviso);
  return {
    attivi: attivi.length,
    alMese: Math.round(attivi.reduce((s, r) => s + r.costoMensile, 0) * 100) / 100,
    allAnno: Math.round(attivi.reduce((s, r) => s + r.costoAnnuo, 0) * 100) / 100,
    aumentati: attivi.filter((r) => r.aumento).length,
    aBreve: attivi.filter((r) => r.prossima && r.prossima <= entro),
    fermi: ricorrenti.filter((r) => !r.attivo).length,
  };
}
