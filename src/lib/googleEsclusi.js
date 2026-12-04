import { supabase } from "./supabase";
import { segnalaDatiCambiati } from "./deleteWithUndo";

/**
 * Toglie dall'app eventi/turni arrivati da Google e li segna come "esclusi",
 * così le prossime sincronizzazioni non li riportano. Con "Annulla" torna tutto com'era.
 *
 * @param righe [{ tabella: "eventi_generici"|"turni_assegnati", id, google_event_id, member_id, titolo?, data? }]
 */
export async function rimuoviSincronizzati({ workspaceId, righe, showToast, messaggio }) {
  if (!righe.length) return { error: null };
  const tolte = [];
  for (const tabella of ["eventi_generici", "turni_assegnati"]) {
    const ids = righe.filter((r) => r.tabella === tabella).map((r) => r.id);
    if (!ids.length) continue;
    const { data, error } = await supabase.from(tabella).delete().in("id", ids).select();
    if (error) return { error };
    tolte.push({ tabella, righe: data || [] });
  }
  const esclusi = righe.filter((r) => r.google_event_id && r.member_id).map((r) => ({
    workspace_id: workspaceId, member_id: r.member_id, google_event_id: r.google_event_id, titolo: r.titolo || null, data: r.data || null,
  }));
  if (esclusi.length) await supabase.from("google_sync_esclusi").upsert(esclusi, { onConflict: "workspace_id,member_id,google_event_id" });
  segnalaDatiCambiati();

  showToast(messaggio, "success", {
    actionLabel: "Annulla",
    duration: 6000,
    onAction: async () => {
      for (const t of tolte) if (t.righe.length) await supabase.from(t.tabella).insert(t.righe);
      for (const e of esclusi) await supabase.from("google_sync_esclusi").delete().match({ workspace_id: e.workspace_id, member_id: e.member_id, google_event_id: e.google_event_id });
      showToast("Ripristinato");
      segnalaDatiCambiati();
    },
  });
  return { error: null };
}

/** Riporta gli esclusi: alla prossima sincronizzazione torneranno. */
export async function riammettiEsclusi(workspaceId, memberId, googleIds = null) {
  let q = supabase.from("google_sync_esclusi").delete().eq("workspace_id", workspaceId).eq("member_id", memberId);
  if (googleIds) q = q.in("google_event_id", googleIds);
  return q;
}
