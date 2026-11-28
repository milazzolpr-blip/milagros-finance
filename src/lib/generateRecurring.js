import { supabase } from "./supabase";
import { invalidateTransactions } from "./fetchAllTransactions";
import { todayLocal, parseISODate, addDaysISO, clampedDate } from "./date";
import { normalizzaMetodo } from "./metodiPagamento";

// Limite di sicurezza: quante occorrenze arretrate generare al massimo in un colpo solo
// per ogni ricorrenza (circa 2 anni di settimanali, 10 anni di mensili).
const MAX_RECUPERO = 120;

/**
 * Calcola le date (YYYY-MM-DD) in cui una spesa ricorrente andava registrata
 * e non lo è ancora stata, fino a `oggi` compreso. Funzione pura, senza accessi al
 * database, così si può testare.
 *
 * - mensile: ogni mese il giorno `giorno` (31 diventa l'ultimo giorno del mese)
 * - annuale: ogni anno nel mese di `data_inizio`, il giorno `giorno`
 * - settimanale: ogni 7 giorni a partire da `data_inizio`
 *
 * Si parte dal giorno dopo `last_generated_date` (o da `data_inizio` la prima volta),
 * così i mesi in cui nessuno ha aperto l'app vengono recuperati, mentre una transazione
 * generata e poi cancellata a mano non viene ricreata.
 */
export function dueOccurrences(r, oggi) {
  if (r.status !== "active") return [];
  const inizio = r.last_generated_date && r.last_generated_date >= r.data_inizio
    ? addDaysISO(r.last_generated_date, 1)
    : r.data_inizio;
  const fine = r.data_fine && r.data_fine < oggi ? r.data_fine : oggi;
  if (inizio > fine) return [];

  let rimanenti = r.num_occorrenze ? r.num_occorrenze - (r.occorrenze_generate || 0) : MAX_RECUPERO;
  rimanenti = Math.min(rimanenti, MAX_RECUPERO);
  if (rimanenti <= 0) return [];

  const date = [];
  const push = (d) => {
    if (d >= inizio && d <= fine && date.length < rimanenti) date.push(d);
  };

  if (r.frequenza === "settimanale") {
    // Allinea al primo giorno >= inizio che cade a multipli di 7 da data_inizio.
    const giorniDaInizio = Math.round((parseISODate(inizio) - parseISODate(r.data_inizio)) / 86400000);
    let d = addDaysISO(r.data_inizio, Math.ceil(giorniDaInizio / 7) * 7);
    while (d <= fine && date.length < rimanenti) { push(d); d = addDaysISO(d, 7); }
    return date;
  }

  const passoMesi = r.frequenza === "annuale" ? 12 : r.frequenza === "mensile" ? 1 : null;
  if (!passoMesi) return [];

  const start = parseISODate(inizio);
  const mesePartenza = r.frequenza === "annuale" ? parseISODate(r.data_inizio).getMonth() + 1 : start.getMonth() + 1;
  let anno = start.getFullYear();
  let mese = mesePartenza;
  // Per l'annuale, se il mese dell'anno di partenza è già passato si comincia dall'anno dopo
  // (il controllo d >= inizio scarta comunque le date precedenti).
  for (let i = 0; i < MAX_RECUPERO * 2 && date.length < rimanenti; i++) {
    const d = clampedDate(anno, mese, r.giorno);
    if (d > fine) break;
    push(d);
    mese += passoMesi;
    while (mese > 12) { mese -= 12; anno++; }
  }
  return date;
}

/**
 * Genera le transazioni delle spese ricorrenti arretrate del workspace.
 * Gira all'apertura dell'app (non è un cron), ma recupera tutte le occorrenze
 * perse da allora. I doppioni sono impediti dal database: l'indice unico su
 * (recurring_id, date) fa ignorare la seconda insert se due dispositivi
 * aprono l'app nello stesso momento.
 */
export async function generateDueRecurring(workspaceId) {
  const { data: ricorrenti } = await supabase
    .from("recurring_categories")
    .select("*")
    .eq("workspace_id", workspaceId)
    .eq("status", "active");

  if (!ricorrenti || ricorrenti.length === 0) return 0;

  const oggi = todayLocal();
  let generated = 0;

  for (const r of ricorrenti) {
    const date = dueOccurrences(r, oggi);
    if (date.length === 0) continue;

    const rows = date.map((d) => ({
      workspace_id: workspaceId,
      recurring_id: r.id,
      member_id: r.member_id,
      date: d,
      mese: d.slice(0, 7),
      tipo: "uscita",
      importo: r.importo,
      voce: r.nome,
      macro_categoria: r.macro_categoria,
      micro_categoria: r.micro_categoria || null,
      modalita: normalizzaMetodo(r.modalita),
      note: "Generata automaticamente da spesa ricorrente",
    }));

    const { data: inserite, error: insertError } = await supabase
      .from("transactions")
      .upsert(rows, { onConflict: "recurring_id,date", ignoreDuplicates: true })
      .select("id");

    if (insertError) continue;
    invalidateTransactions();
    const nuove = inserite?.length || 0;

    // Se nuove = 0 un altro dispositivo ha già fatto il lavoro: non sovrascriviamo i suoi contatori.
    if (nuove === 0) continue;

    const occorrenze = (r.occorrenze_generate || 0) + nuove;
    await supabase.from("recurring_categories").update({
      last_generated_date: date[date.length - 1],
      occorrenze_generate: occorrenze,
      status: r.num_occorrenze && occorrenze >= r.num_occorrenze ? "stopped" : "active",
    }).eq("id", r.id);

    generated += nuove;
  }

  return generated;
}

