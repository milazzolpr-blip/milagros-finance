// Le categorie di entrata segnate come "fisse" (stipendi, pensioni, assegni), per la capacità di spesa.
import { supabase } from "./supabase";
import { chiaveCategoria } from "./capacitaGiornaliera";

/** Set di chiavi "macro|micro" delle categorie fisse della casa (vuoto se nessuna è segnata). */
export async function caricaEntrateFisse(workspaceId) {
  const { data } = await supabase.from("category_mappings").select("macro_categoria, micro_categoria").eq("workspace_id", workspaceId).eq("is_standard", true);
  return new Set((data || []).map((c) => chiaveCategoria(c.macro_categoria, c.micro_categoria)));
}
