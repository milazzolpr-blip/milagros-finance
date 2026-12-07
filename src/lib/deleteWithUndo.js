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
 * figli: [{ table, fk }] righe collegate che il database cancella a cascata (es. i versamenti
 * di un obiettivo): vengono lette prima e, con Annulla, rimesse dopo la riga principale.
 *
 * collegati: [{ table, fk }] righe che il database scollega (fk → null, es. i movimenti di un
 * capitolo): con Annulla vengono ricollegate.
 *
 * @returns {Promise<{ error: object|null }>}
 */
export async function deleteWithUndo({ table, id, showToast, messaggio, figli = [], collegati = [] }) {
  const salvati = [];
  const legami = [];
  for (const c of collegati) {
    const { data, error } = await supabase.from(c.table).select("id").eq(c.fk, id);
    if (error) return { error };
    legami.push({ ...c, ids: (data || []).map((r) => r.id) });
  }
  for (const f of figli) {
    const { data, error } = await supabase.from(f.table).select("*").eq(f.fk, id);
    if (error) return { error };
    salvati.push({ table: f.table, righe: data || [] });
  }
  const { data: righe, error } = await supabase.from(table).delete().eq("id", id).select();
  if (error) return { error };
  if (!righe?.length) return { error: { message: "Non hai i permessi per eliminarlo, o è già stato eliminato." } };
  invalidateTransactions();

  showToast(messaggio, "success", {
    actionLabel: "Annulla",
    onAction: async () => {
      const { error: restoreError } = await supabase.from(table).insert(righe);
      if (restoreError) {
        showToast("Ripristino non riuscito: " + restoreError.message, "error");
        return;
      }
      for (const f of salvati) {
        if (!f.righe.length) continue;
        const { error: e } = await supabase.from(f.table).insert(f.righe);
        if (e) { showToast("Ripristino parziale: " + e.message, "error"); return; }
      }
      for (const l of legami) {
        if (!l.ids.length) continue;
        const { error: e } = await supabase.from(l.table).update({ [l.fk]: id }).in("id", l.ids);
        if (e) { showToast("Ripristino parziale: " + e.message, "error"); return; }
      }
      showToast("Ripristinato");
      segnalaDatiCambiati();
    },
  });
  return { error: null };
}
