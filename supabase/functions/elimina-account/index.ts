// Elimina l'account di chi la chiama (richiesto da App Store e Google Play: eliminazione dall'interno dell'app).
// 1. Riconosce l'utente dal suo token (non si può eliminare qualcun altro).
// 2. public.elimina_dati_utente: case in cui era l'unico membro eliminate, nelle altre esce
//    (un altro membro diventa amministratore), riferimenti all'account scollegati.
// 3. Toglie i file delle case eliminate e la foto profilo.
// 4. Elimina l'utente da Auth (profilo e iscrizioni push se ne vanno a cascata).
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (dati: unknown, status = 200) =>
  new Response(JSON.stringify(dati), { status, headers: { ...cors, "Content-Type": "application/json" } });

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

async function svuotaCartella(bucket: string, cartella: string) {
  // Le cartelle possono avere sottocartelle: si scende finché ci sono file.
  const { data } = await admin.storage.from(bucket).list(cartella, { limit: 1000 });
  if (!data?.length) return;
  const file = data.filter((f) => f.id).map((f) => `${cartella}/${f.name}`);
  const sotto = data.filter((f) => !f.id).map((f) => `${cartella}/${f.name}`);
  if (file.length) await admin.storage.from(bucket).remove(file);
  for (const s of sotto) await svuotaCartella(bucket, s);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ errore: "metodo non ammesso" }, 405);

  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const { data: chi, error: authErr } = await admin.auth.getUser(token);
  if (authErr || !chi?.user) return json({ errore: "Accesso non valido: rientra e riprova." }, 401);
  const uid = chi.user.id;

  let corpo: Record<string, string> = {};
  try { corpo = await req.json(); } catch { /* vuoto */ }
  if (corpo.conferma !== "ELIMINA") return json({ errore: "Conferma mancante" }, 400);

  const { data: eliminate, error: dbErr } = await admin.rpc("elimina_dati_utente", { uid });
  if (dbErr) return json({ errore: "Non sono riuscito a eliminare i dati: " + dbErr.message }, 500);

  for (const ws of (eliminate as string[]) || []) {
    await svuotaCartella("receipts", ws);
    await svuotaCartella("attivita-allegati", ws);
  }
  await svuotaCartella("avatars", uid);

  const { error: delErr } = await admin.auth.admin.deleteUser(uid);
  if (delErr) return json({ errore: "Dati eliminati, ma l'account no: " + delErr.message }, 500);
  return json({ ok: true, caseEliminate: (eliminate as string[])?.length || 0 });
});
