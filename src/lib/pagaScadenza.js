import { supabase } from "./supabase";
import { invalidateTransactions } from "./fetchAllTransactions";
import { todayLocal } from "./date";
import { euroPlain } from "../theme";

/**
 * Segna una scadenza come pagata: crea la spesa in Finanza (data di oggi) e la collega
 * alla scadenza. Mostra un toast che dice esattamente cosa è stato registrato,
 * con "Vedi" per andare in Finanza.
 *
 * @returns {Promise<boolean>} true se tutto è andato a buon fine
 */
export async function pagaScadenza({ scadenza, workspace, member, showToast, onVedi }) {
  const oggi = todayLocal();
  const { data: tx, error: txError } = await supabase.from("transactions").insert({
    workspace_id: workspace.id,
    member_id: scadenza.member_id || member?.id,
    date: oggi,
    mese: oggi.slice(0, 7),
    tipo: "uscita",
    importo: scadenza.importo || 0,
    voce: scadenza.titolo,
    macro_categoria: scadenza.macro_categoria,
    micro_categoria: scadenza.micro_categoria,
    note: "Generata da una scadenza segnata come pagata",
  }).select().single();

  invalidateTransactions();
  if (txError) {
    showToast("Errore nel creare la transazione: " + txError.message, "error");
    return false;
  }

  const { error: updError } = await supabase.from("scadenze").update({
    stato: "pagato",
    data_pagamento: oggi,
    transaction_id: tx.id,
  }).eq("id", scadenza.id);

  if (updError) {
    showToast("La spesa è stata creata, ma il collegamento con la scadenza è fallito: " + updError.message, "error");
    return false;
  }

  const categoria = scadenza.micro_categoria || scadenza.macro_categoria;
  showToast(
    `Pagata: spesa di ${euroPlain(Number(tx.importo))}${categoria ? ` in ${categoria}` : ""} registrata oggi`,
    "success",
    onVedi ? { actionLabel: "Vedi", onAction: onVedi } : {},
  );
  return true;
}
