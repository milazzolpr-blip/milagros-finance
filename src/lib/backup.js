// Backup della casa: tutti i dati in un file JSON, e i movimenti anche in CSV per Excel.
import { supabase } from "./supabase";
import { scaricaTutte } from "./fetchAllTransactions";

// Tabelle della casa con workspace_id. Liste e obiettivi si portano dietro le loro righe.
const TABELLE_CASA = ["scadenze", "eventi_generici", "turni_assegnati", "aziende", "turni_suggeriti", "entita_familiari", "entita_attivita",
  "attivita_suggerite", "liste", "conti_deposito", "capitoli_spesa", "category_mappings", "recurring_categories",
  "divisione_spese", "pareggi", "patrimonio_voci"];

/** Movimenti in CSV (separatore ";" e virgola decimale, come Excel in italiano). */
export function csvMovimenti(movimenti, nomi = {}) {
  const intestazione = ["Data", "Tipo", "Importo", "Voce", "Categoria", "Sottocategoria", "Pagamento", "Chi", "Detraibile", "Note"];
  const esc = (v) => (/[;"\n]/.test(String(v ?? "")) ? `"${String(v).replace(/"/g, '""')}"` : String(v ?? ""));
  const righe = [...movimenti]
    .sort((a, b) => (a.date || "").localeCompare(b.date || ""))
    .map((t) => [t.date, t.tipo, Number(t.importo).toFixed(2).replace(".", ","), t.voce, t.macro_categoria, t.micro_categoria, t.modalita,
      nomi[t.member_id] || "", t.detraibile || "", t.note]);
  return [intestazione, ...righe].map((r) => r.map(esc).join(";")).join("\n");
}

/** Legge tutto quello che c'è nella casa. */
export async function raccogliBackup(workspace) {
  const ws = workspace.id;
  const [movimenti, membri, ...altre] = await Promise.all([
    scaricaTutte(ws, { colonne: "*" }), // il backup tiene ogni colonna
    supabase.from("workspace_members").select("id, display_name, colore, role, status").eq("workspace_id", ws),
    ...TABELLE_CASA.map((t) => supabase.from(t).select("*").eq("workspace_id", ws)),
  ]);
  const dati = { transactions: movimenti || [], workspace_members: membri.data || [] };
  TABELLE_CASA.forEach((t, i) => { dati[t] = altre[i].data || []; });
  const idListe = dati.liste.map((l) => l.id);
  const idConti = dati.conti_deposito.map((c) => c.id);
  const idVoci = dati.patrimonio_voci.map((v) => v.id);
  const [articoli, versamenti, valori] = await Promise.all([
    idListe.length ? supabase.from("liste_articoli").select("*").in("lista_id", idListe) : { data: [] },
    idConti.length ? supabase.from("deposito_movimenti").select("*").in("conto_id", idConti) : { data: [] },
    idVoci.length ? supabase.from("patrimonio_valori").select("*").in("voce_id", idVoci) : { data: [] },
  ]);
  dati.liste_articoli = articoli.data || [];
  dati.deposito_movimenti = versamenti.data || [];
  dati.patrimonio_valori = valori.data || [];
  return { app: "Quadra", versione: 1, creato: new Date().toISOString(), casa: { id: ws, nome: workspace.nome }, dati };
}

/** Fa scaricare un file al browser. */
export function scaricaFile(nome, contenuto, tipo) {
  const blob = new Blob([contenuto], { type: tipo });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
