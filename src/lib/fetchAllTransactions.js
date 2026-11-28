import { supabase } from "./supabase";

/**
 * Supabase limita ogni query a 1000 righe di default. Con migliaia di
 * transazioni, una query "semplice" ne restituisce solo le prime 1000.
 * Questo helper pagina automaticamente finché non ha letto tutto.
 */
async function scaricaTutte(workspaceId) {
  const PAGE_SIZE = 1000;
  let all = [];
  let from = 0;

  while (true) {
    let query = supabase
      .from("transactions")
      .select("*")
      .eq("workspace_id", workspaceId)
      .order("date", { ascending: false })
      .order("created_at", { ascending: false })
      .order("id", { ascending: false }) // tiebreaker: senza di esso la paginazione puo' duplicare/saltare righe
      .range(from, from + PAGE_SIZE - 1);

    const { data, error } = await query;
    if (error) throw error;

    all = all.concat(data || []);
    if (!data || data.length < PAGE_SIZE) break;
    from += PAGE_SIZE;
  }

  return all;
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
