import { supabase } from "./supabase";
import { invalidateTransactions } from "./fetchAllTransactions";
import { todayLocal, clampedDate } from "./date";
import { euroPlain } from "../theme";

/**
 * Segna una scadenza come pagata: crea la spesa in Finanza (data di oggi) e la collega
 * alla scadenza. Mostra un toast che dice esattamente cosa è stato registrato,
 * con "Vedi" per andare in Finanza.
 *
 * @returns {Promise<boolean>} true se tutto è andato a buon fine
 */
/** Data della prossima occorrenza di una scadenza ricorrente (null se non ricorrente). */
export function prossimaData(dataIso, ricorrenza) {
  const [y, m, d] = dataIso.split("-").map(Number);
  if (ricorrenza === "mensile") return m === 12 ? clampedDate(y + 1, 1, d) : clampedDate(y, m + 1, d);
  if (ricorrenza === "annuale") return clampedDate(y + 1, m, d);
  return null;
}

export async function pagaScadenza({ scadenza: parziale, workspace, member, showToast, onVedi }) {
  const oggi = todayLocal();
  // Le liste (calendario, home) caricano solo alcuni campi: qui serve la scadenza completa.
  const { data: completa } = await supabase.from("scadenze").select("*").eq("id", parziale.id).maybeSingle();
  const scadenza = completa || parziale;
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

  // Scadenza ricorrente: crea subito la prossima (se non esiste già).
  let prossima = null;
  const dataProssima = prossimaData(scadenza.data_scadenza, scadenza.ricorrenza);
  if (dataProssima) {
    const { data: esiste } = await supabase.from("scadenze").select("id").eq("workspace_id", workspace.id)
      .eq("titolo", scadenza.titolo).eq("data_scadenza", dataProssima).limit(1);
    if (!esiste?.length) {
      const { id: _id, created_at: _c, updated_at: _u, transaction_id: _t, data_pagamento: _p, stato: _s, ...resto } = scadenza;
      const { error } = await supabase.from("scadenze").insert({ ...resto, data_scadenza: dataProssima, stato: "da_pagare" });
      if (!error) prossima = dataProssima;
    }
  }

  const categoria = scadenza.micro_categoria || scadenza.macro_categoria;
  showToast(
    `Pagata: spesa di ${euroPlain(Number(tx.importo))}${categoria ? ` in ${categoria}` : ""} registrata oggi${prossima ? `. Prossima: ${prossima.split("-").reverse().join("/")}` : ""}`,
    "success",
    onVedi ? { actionLabel: "Vedi", onAction: onVedi } : {},
  );
  return true;
}
