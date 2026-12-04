// Coda delle spese registrate senza rete: restano sul telefono e partono appena torna la connessione.
// Ogni voce ha già il suo id, così se l'invio viene ripetuto non si creano doppioni.
import { supabase } from "./supabase";

const CHIAVE = "fam-coda-offline";
export const EVENTO_CODA = "fam:coda-cambiata";

function leggi() {
  try { return JSON.parse(localStorage.getItem(CHIAVE) || "[]"); } catch { return []; }
}
function scrivi(lista) {
  try { localStorage.setItem(CHIAVE, JSON.stringify(lista)); } catch { /* pieno o non disponibile */ }
  window.dispatchEvent(new Event(EVENTO_CODA));
}

/** L'errore è dovuto alla rete (non a dati sbagliati)? */
export function erroreDiRete(error) {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return true;
  return /failed to fetch|network|load failed|fetch failed/i.test(error?.message || "");
}

export function accoda(riga) {
  const id = riga.id || (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()));
  scrivi([...leggi(), { ...riga, id }]);
  return id;
}

export function inAttesa() {
  return leggi();
}

let invioInCorso = null;
/** Prova a mandare tutto. Restituisce quante righe sono partite. */
export function inviaCoda() {
  if (invioInCorso) return invioInCorso;
  invioInCorso = (async () => {
    let inviate = 0;
    for (const riga of leggi()) {
      const { error } = await supabase.from("transactions").insert(riga);
      if (error && error.code !== "23505") {
        if (erroreDiRete(error)) break; // ancora senza rete: riprova più tardi
        continue; // dato rifiutato: lo lasciamo in coda per non perderlo
      }
      scrivi(leggi().filter((x) => x.id !== riga.id));
      inviate++;
    }
    return inviate;
  })().finally(() => { invioInCorso = null; });
  return invioInCorso;
}
