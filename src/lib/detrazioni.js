// Spese detraibili per il 730 (funzioni pure, testabili).
//
// Regole principali (detrazione IRPEF del 19%), semplificate per una stima indicativa:
// - sanitarie: sulla parte che supera la franchigia di 129,11 €;
// - veterinarie: sulla parte tra 129,11 € e 550 €;
// - istruzione (scuola dell'infanzia, primo e secondo ciclo): fino a 800 € per studente;
// - sport dei ragazzi (5-18 anni): fino a 210 € per ragazzo;
// - asilo nido: fino a 632 € per figlio.
// Per redditi alti la detrazione si riduce; i tetti "per figlio" qui valgono come se ce ne fosse uno.
// Dal 2020 serve un pagamento tracciabile, tranne per farmaci, dispositivi medici e strutture pubbliche.

export const ALIQUOTA = 0.19;

export const TIPI_DETRAZIONE = [
  { key: "sanitaria", label: "Spese sanitarie", breve: "Sanitaria", franchigia: 129.11, tetto: null, nota: "Farmaci, visite, analisi, dentista, occhiali" },
  { key: "veterinaria", label: "Spese veterinarie", breve: "Veterinaria", franchigia: 129.11, tetto: 550, nota: "Veterinario e farmaci per gli animali" },
  { key: "istruzione", label: "Scuola", breve: "Scuola", franchigia: 0, tetto: 800, nota: "Mensa, gite, contributi scolastici (fino a 800 € per studente)" },
  { key: "sport_ragazzi", label: "Sport dei ragazzi", breve: "Sport ragazzi", franchigia: 0, tetto: 210, nota: "Dai 5 ai 18 anni (fino a 210 € per ragazzo)" },
  { key: "asilo_nido", label: "Asilo nido", breve: "Asilo nido", franchigia: 0, tetto: 632, nota: "Rette dell'asilo nido (fino a 632 € per figlio)" },
  { key: "altro", label: "Altre detraibili", breve: "Altro", franchigia: 0, tetto: null, nota: "Da verificare con il CAF", senzaStima: true },
];
export const TIPO = Object.fromEntries(TIPI_DETRAZIONE.map((t) => [t.key, t]));

const ANIMALI = /\b(can[ei]|gatt[oi]|animal[ei]|fido)\b/;
const SPORT = /calcio|nuoto|piscina|danza|ballo|judo|karate|basket|pallavolo|volley|tennis|ginnastica|rugby|scherma|equitazione|atletica|sport/;
const RAGAZZI = /scuola|figli|bambin|ragazz|\bnoah\b/;
// Cancelleria, libri e materiale non sono detraibili come spese di istruzione.
const MATERIALE = /materiale|cancelleria|colla|quadern|penn[ae]|matit|zaino|astucc|libr[oi]|grembiul|divisa/;

/** Il tipo di detrazione suggerito per una spesa (dal testo di voce e categorie), o null. */
export function riconosciDetraibile(t) {
  if (!t || t.tipo !== "uscita") return null;
  const testo = `${t.voce || ""} ${t.macro_categoria || ""} ${t.micro_categoria || ""}`.toLowerCase();
  if (/veterinar/.test(testo) || (ANIMALI.test(testo) && /farmac|medic|visit|analisi/.test(testo))) return "veterinaria";
  if (/asilo nido|\bnido\b/.test(testo)) return "asilo_nido";
  if (/farmac|visit[ae] medic|\bmedic[oi]\b|analisi|esami|dentist|ortodont|ottic|occhial|lenti a contatto|fisioterap|ticket|ospedal|pediatr|psicolog|psicoterap|ecografi|radiograf|salute/.test(testo)) return "sanitaria";
  if (SPORT.test(testo) && RAGAZZI.test(testo)) return "sport_ragazzi";
  if (/scuola|mensa scolastica|gita scolastica|universit/.test(testo)) return MATERIALE.test((t.voce || "").toLowerCase()) ? null : "istruzione";
  return null;
}

/** Per un pagamento in contanti la detrazione vale solo per farmaci e dispositivi medici. */
export function avvisoTracciabilita(t) {
  if (!t?.detraibile || !/contant/i.test(t.modalita || "")) return null;
  const testo = `${t.voce || ""} ${t.micro_categoria || ""}`.toLowerCase();
  if (t.detraibile === "sanitaria" && /farmac/.test(testo)) return null;
  return "Pagata in contanti: per detrarla serve un pagamento tracciabile (carta, bancomat, bonifico), tranne farmaci e dispositivi medici.";
}

const anno = (t) => (t.date || "").slice(0, 4);

/**
 * Riepilogo di un anno: per ogni tipo il totale, la parte che conta per la detrazione e la stima del 19%.
 * Solo uscite segnate come detraibili.
 */
export function riepilogoDetrazioni(tx, annoScelto) {
  const segnate = tx.filter((t) => t.tipo === "uscita" && t.detraibile && anno(t) === String(annoScelto));
  const perTipo = TIPI_DETRAZIONE.map((tipo) => {
    const voci = segnate.filter((t) => t.detraibile === tipo.key).sort((a, b) => (b.date || "").localeCompare(a.date || ""));
    const totale = Math.round(voci.reduce((s, t) => s + Number(t.importo || 0), 0) * 100) / 100;
    const base = tipo.senzaStima ? 0 : Math.max(0, Math.min(totale, tipo.tetto ?? Infinity) - tipo.franchigia);
    const stima = Math.round(base * ALIQUOTA * 100) / 100;
    const inContanti = voci.filter((t) => avvisoTracciabilita(t)).length;
    return { ...tipo, voci, totale, base, stima, inContanti };
  }).filter((x) => x.voci.length > 0);
  return {
    perTipo,
    totale: Math.round(perTipo.reduce((s, x) => s + x.totale, 0) * 100) / 100,
    stima: Math.round(perTipo.reduce((s, x) => s + x.stima, 0) * 100) / 100,
    numero: segnate.length,
  };
}

/** Spese dell'anno che sembrano detraibili ma non sono ancora segnate. */
export function possibiliDimenticanze(tx, annoScelto) {
  return tx
    .filter((t) => !t.detraibile && anno(t) === String(annoScelto))
    .map((t) => ({ t, suggerito: riconosciDetraibile(t) }))
    .filter((x) => x.suggerito)
    .sort((a, b) => (b.t.date || "").localeCompare(a.t.date || ""));
}

/** Testo CSV (separatore ";" e virgola decimale, come piace a Excel in italiano) per il CAF. */
export function csvDetrazioni(riepilogo, annoScelto) {
  const righe = [["Anno", "Tipo", "Data", "Descrizione", "Categoria", "Pagamento", "Importo"]];
  riepilogo.perTipo.forEach((g) => g.voci.forEach((t) => righe.push([
    annoScelto, g.label, t.date, t.voce || "", t.micro_categoria || t.macro_categoria || "", t.modalita || "",
    Number(t.importo).toFixed(2).replace(".", ","),
  ])));
  const esc = (v) => (/[;"\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
  return righe.map((r) => r.map(esc).join(";")).join("\n");
}
