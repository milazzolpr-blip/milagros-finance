import { supabase } from "./supabase";
import { currentMonthLocal } from "./date";
import { euroPlain } from "../theme";

const SOGLIE_DEFAULT = [70, 100];

/**
 * Funzione pura (testabile): dato lo speso del mese per categoria, i limiti e gli avvisi
 * già inviati, restituisce gli avvisi nuovi da creare. Per ogni categoria segnala solo
 * la soglia più alta raggiunta e non ancora notificata (niente doppio avviso 70% + 100%
 * se con una sola spesa si salta direttamente oltre il limite).
 *
 * @param speso       { [macro]: importo speso nel mese }
 * @param limiti      { [macro]: { limit, thresholds, enabled } }
 * @param giaInviati  Set di chiavi "macro|soglia" già notificate in questo mese
 */
export function nuoviAvvisiBudget(speso, limiti, giaInviati) {
  const avvisi = [];
  for (const [macro, { limit, thresholds, enabled }] of Object.entries(limiti)) {
    if (enabled === false || !limit || limit <= 0) continue;
    const pct = ((speso[macro] || 0) / limit) * 100;
    const soglie = (thresholds?.length ? thresholds : SOGLIE_DEFAULT).map(Number).sort((a, b) => b - a);
    const raggiunta = soglie.find((s) => pct >= s);
    if (raggiunta == null || giaInviati.has(`${macro}|${raggiunta}`)) continue;
    avvisi.push({ macro, soglia: raggiunta, pct, speso: speso[macro] || 0, limit });
  }
  return avvisi;
}

export function testoAvviso(a) {
  return a.soglia >= 100
    ? `${a.macro}: budget superato (${euroPlain(a.speso)} su ${euroPlain(a.limit)})`
    : `${a.macro}: hai usato il ${Math.floor(a.pct)}% del budget (${euroPlain(a.speso)} su ${euroPlain(a.limit)})`;
}

/**
 * Controlla i budget mensili per categoria e crea una notifica in-app per ogni soglia
 * raggiunta e non ancora segnalata questo mese. Rispetta la preferenza
 * "Alert budget categoria" del profilo.
 *
 * @returns {Promise<Array>} gli avvisi creati (vuoto se nessuno)
 */
export async function checkBudgetAlerts(workspaceId, userId) {
  const mese = currentMonthLocal();

  const [{ data: profilo }, { data: categorie }, { data: tx }, { data: inviati }] = await Promise.all([
    supabase.from("profiles").select("notif_budget_alerts").eq("id", userId).maybeSingle(),
    supabase.from("category_mappings").select("macro_categoria, monthly_limit, alert_thresholds_monthly, alerts_enabled").eq("workspace_id", workspaceId).not("monthly_limit", "is", null),
    supabase.from("transactions").select("macro_categoria, importo").eq("workspace_id", workspaceId).eq("mese", mese).eq("tipo", "uscita"),
    supabase.from("notifications").select("category_name, threshold_pct").eq("recipient_user_id", userId).eq("workspace_id", workspaceId).eq("type", "budget_alert").eq("period", mese),
  ]);

  if (profilo?.notif_budget_alerts === false) return [];
  if (!categorie?.length) return [];

  const limiti = {};
  categorie.forEach((c) => {
    const l = limiti[c.macro_categoria] || { limit: 0, thresholds: c.alert_thresholds_monthly, enabled: c.alerts_enabled };
    l.limit = Math.max(l.limit, Number(c.monthly_limit));
    limiti[c.macro_categoria] = l;
  });

  const speso = {};
  (tx || []).forEach((t) => {
    if (t.macro_categoria) speso[t.macro_categoria] = (speso[t.macro_categoria] || 0) + Number(t.importo);
  });

  // Una soglia più alta già notificata copre anche le più basse.
  const giaInviati = new Set();
  (inviati || []).forEach((n) => {
    const soglie = limiti[n.category_name]?.thresholds?.length ? limiti[n.category_name].thresholds : SOGLIE_DEFAULT;
    soglie.map(Number).filter((s) => s <= Number(n.threshold_pct)).forEach((s) => giaInviati.add(`${n.category_name}|${s}`));
  });

  const avvisi = nuoviAvvisiBudget(speso, limiti, giaInviati);
  if (avvisi.length === 0) return [];

  await supabase.from("notifications").insert(avvisi.map((a) => ({
    workspace_id: workspaceId,
    recipient_user_id: userId,
    type: "budget_alert",
    title: a.soglia >= 100 ? `Budget superato: ${a.macro}` : `Budget quasi esaurito: ${a.macro}`,
    body: testoAvviso(a),
    entity_type: "budget",
    category_name: a.macro,
    threshold_pct: a.soglia,
    period: mese,
    navigate_to: "/app/finanza",
  })));

  return avvisi;
}
