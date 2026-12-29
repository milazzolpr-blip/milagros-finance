// Aggiornamento in tempo reale: quando qualcuno della casa cambia qualcosa (una spesa, un elemento
// della lista, una scadenza…), le pagine aperte sugli altri telefoni si ricaricano da sole.
import { useEffect, useRef } from "react";
import { supabase } from "./supabase";
import { segnalaDatiCambiati } from "./deleteWithUndo";

// Tabelle con workspace_id: filtrate per casa. Le altre (senza workspace_id) le filtra la RLS.
const PER_CASA = ["transactions", "scadenze", "eventi_generici", "entita_attivita", "turni_assegnati", "liste", "conti_deposito", "capitoli_spesa", "pareggi", "divisione_spese", "patrimonio_voci"];
const SENZA_CASA = ["liste_articoli", "deposito_movimenti", "patrimonio_valori"];

/**
 * Ascolta le modifiche della casa e le notifiche nuove per l'utente.
 * onNotifica(riga): chiamata quando arriva una notifica nuova.
 */
export function useTempoReale(workspaceId, userId, { onNotifica } = {}) {
  const onNotificaRef = useRef(onNotifica);
  onNotificaRef.current = onNotifica;

  useEffect(() => {
    if (!workspaceId || !userId) return;
    let timer = null;
    // Più modifiche ravvicinate (es. una lista spuntata di fila) = una sola ricarica.
    const ricarica = () => {
      clearTimeout(timer);
      timer = setTimeout(() => segnalaDatiCambiati(), 400);
    };

    let canale = supabase.channel(`casa-${workspaceId}`);
    PER_CASA.forEach((t) => {
      canale = canale.on("postgres_changes", { event: "*", schema: "public", table: t, filter: `workspace_id=eq.${workspaceId}` }, ricarica);
    });
    SENZA_CASA.forEach((t) => {
      canale = canale.on("postgres_changes", { event: "*", schema: "public", table: t }, ricarica);
    });
    canale = canale.on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: `recipient_user_id=eq.${userId}` },
      (p) => onNotificaRef.current?.(p.new));
    canale.subscribe();

    return () => {
      clearTimeout(timer);
      supabase.removeChannel(canale);
    };
  }, [workspaceId, userId]);
}
