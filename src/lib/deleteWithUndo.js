import { supabase } from "./supabase";
import { invalidateTransactions } from "./fetchAllTransactions";

// Evento globale: Layout lo ascolta e ricarica i dati di tutte le pagine.
export const EVENTO_DATI_CAMBIATI = "fam:dati-cambiati";
export function segnalaDatiCambiati() {
  invalidateTransactions();
  window.dispatchEvent(new Event(EVENTO_DATI_CAMBIATI));
}

/**
 * Elimina una riga e mostra un toast con "Annulla" per qualche secondo.
 * La riga eliminata viene restituita dal database (.select()) e, se l'utente
 * preme Annulla, reinserita identica (stesso id), così collegamenti e storico restano validi.
 *
 * @returns {Promise<{ error: object|null }>}
 */
export async function deleteWithUndo({ table, id, showToast, messaggio }) {
  const { data: righe, error } = await supabase.from(table).delete().eq("id", id).select();
  if (error) return { error };
  invalidateTransactions();

  showToast(messaggio, "success", {
    actionLabel: "Annulla",
    onAction: async () => {
      if (!righe?.length) return;
      const { error: restoreError } = await supabase.from(table).insert(righe);
      if (restoreError) {
        showToast("Ripristino non riuscito: " + restoreError.message, "error");
        return;
      }
      showToast("Ripristinato");
      segnalaDatiCambiati();
    },
  });
  return { error: null };
}
