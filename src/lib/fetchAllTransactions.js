import { supabase } from "./supabase";

// Le colonne che servono alle pagine: niente codici interni ripetuti su ogni riga
// (workspace_id, created_by, recurring_id, updated_at…), così il download pesa meno.
const COLONNE_APP = "id, member_id, date, mese, tipo, importo, voce, micro_categoria, macro_categoria, modalita, capitolo_id, note, created_at, receipt_url, detraibile, personale";
const PAGINA = 1000;   // Supabase restituisce al massimo 1000 righe per richiesta
const IN_PARALLELO = 4;

/**
 * Tutte le transazioni della casa, più recenti prima.
 * Prima chiede quante sono, poi scarica le pagine da 1000 in parallelo (4 alla volta)
 * invece che una dopo l'altra: con molti anni di dati il caricamento è molto più rapido.
 * colonne: "*" per avere tutto (backup), altrimenti solo quelle usate dall'app.
 */
export async function scaricaTutte(workspaceId, { colonne = COLONNE_APP } = {}) {
  const { count, error: errConto } = await supabase.from("transactions").select("id", { count: "exact", head: true }).eq("workspace_id", workspaceId);
  if (errConto) throw errConto;
  const pagine = Math.max(1, Math.ceil((count || 0) / PAGINA));
  const pagina = async (n) => {
    const { data, error } = await supabase.from("transactions").select(colonne).eq("workspace_id", workspaceId)
      .order("date", { ascending: false })
      .order("created_at", { ascending: false })
      .order("id", { ascending: false }) // tiebreaker: senza di esso la paginazione puo' duplicare/saltare righe
      .range(n * PAGINA, n * PAGINA + PAGINA - 1);
    if (error) throw error;
    return data || [];
  };
  const risultati = [];
  for (let n = 0; n < pagine; n += IN_PARALLELO) {
    const gruppo = Array.from({ length: Math.min(IN_PARALLELO, pagine - n) }, (_, k) => pagina(n + k));
    risultati.push(...(await Promise.all(gruppo)));
  }
  let tutte = risultati.flat();
  // Se nel frattempo qualcuno ha aggiunto movimenti oltre il conteggio, prendiamo anche la coda.
  if (tutte.length === pagine * PAGINA) {
    let n = pagine;
    for (;;) { const altre = await pagina(n++); tutte = tutte.concat(altre); if (altre.length < PAGINA) break; }
  }
  // Doppioni possibili se una riga si è spostata tra due pagine durante il download.
  const visti = new Set();
  return tutte.filter((t) => (visti.has(t.id) ? false : (visti.add(t.id), true)));
}

// ---------- Cache condivisa tra le pagine ----------
// Home, Dashboard, Mesi e Storico chiedevano tutte la lista completa (la Dashboard tre volte).
// Ora la lista completa si scarica una volta e le richieste per un singolo mese la filtrano.
// La cache si svuota a ogni modifica (invalidateTransactions) e comunque dopo CACHE_MS,
// così le spese inserite da un altro membro compaiono al massimo dopo pochi secondi.
const CACHE_MS = 20000;
const cache = new Map(); // workspaceId -> { promise, at }

export function invalidateTransactions() {
  cache.clear();
}

function tutteInCache(workspaceId) {
  const voce = cache.get(workspaceId);
  if (voce && Date.now() - voce.at < CACHE_MS) return voce.promise;
  const promise = scaricaTutte(workspaceId);
  cache.set(workspaceId, { promise, at: Date.now() });
  promise.catch(() => cache.delete(workspaceId)); // un errore non resta in cache
  return promise;
}

/**
 * Tutte le transazioni del workspace (più recenti prima), o solo quelle di un mese.
 * Restituisce sempre un array nuovo: chi lo riceve può ordinarlo o modificarlo.
 */
export async function fetchAllTransactions(workspaceId, { mese } = {}) {
  // Anche per un solo mese si usa la lista completa: quasi tutte le pagine la chiedono comunque
  // e così chiamate parallele (mese corrente + precedente + tutte) fanno un solo download.
  const tutte = await tutteInCache(workspaceId);
  return mese ? tutte.filter((t) => t.mese === mese) : tutte.slice();
}
