// Invia le notifiche push di F.A.M. ai telefoni iscritti.
//
// Due modi d'uso:
// - { "azione": "chiave" }  → restituisce la chiave pubblica VAPID (la crea la prima volta).
//   Aperto a tutti: la chiave pubblica non è un segreto.
// - { "notification_id": "…" } con header x-fam-segreto → manda quella notifica ai telefoni
//   del destinatario. Lo chiama il trigger del database (vedi migrazione notifiche_push).
//
// Le chiavi stanno in public.push_config, leggibile solo con la service role.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import webpush from "npm:web-push@3.6.7";

const SOGGETTO = "https://piaytliuikehmowlnxdh.supabase.co";
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (dati: unknown, status = 200) =>
  new Response(JSON.stringify(dati), { status, headers: { ...cors, "Content-Type": "application/json" } });

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

async function chiavi() {
  const { data } = await db.from("push_config").select("public_key, private_key").eq("id", 1).maybeSingle();
  if (data) return data;
  const nuove = webpush.generateVAPIDKeys();
  const riga = { id: 1, public_key: nuove.publicKey, private_key: nuove.privateKey };
  // Se due richieste arrivano insieme vince la prima: rileggiamo quello che c'è.
  await db.from("push_config").upsert(riga, { onConflict: "id", ignoreDuplicates: true });
  const { data: salvate } = await db.from("push_config").select("public_key, private_key").eq("id", 1).single();
  return salvate!;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  let corpo: Record<string, string> = {};
  try { corpo = await req.json(); } catch { /* corpo vuoto */ }

  if (corpo.azione === "chiave") {
    const k = await chiavi();
    return json({ chiave: k.public_key });
  }

  // Invio: solo dal database.
  const { data: segreto } = await db.rpc("push_segreto");
  if (!segreto || req.headers.get("x-fam-segreto") !== segreto) return json({ errore: "non autorizzato" }, 401);
  if (!corpo.notification_id) return json({ errore: "notification_id mancante" }, 400);

  const { data: n } = await db.from("notifications").select("id, recipient_user_id, title, body, navigate_to, type").eq("id", corpo.notification_id).maybeSingle();
  if (!n) return json({ inviate: 0 });
  const { data: telefoni } = await db.from("push_subscriptions").select("id, endpoint, p256dh, auth").eq("user_id", n.recipient_user_id);
  if (!telefoni?.length) return json({ inviate: 0 });

  const k = await chiavi();
  webpush.setVapidDetails(SOGGETTO, k.public_key, k.private_key);
  const payload = JSON.stringify({ titolo: n.title, testo: n.body || "", url: n.navigate_to || "/app", tag: n.type === "riepilogo" ? "riepilogo" : n.id });

  let inviate = 0;
  await Promise.all(telefoni.map(async (t) => {
    try {
      await webpush.sendNotification({ endpoint: t.endpoint, keys: { p256dh: t.p256dh, auth: t.auth } }, payload, { TTL: 60 * 60 * 24 });
      inviate++;
    } catch (e) {
      const codice = (e as { statusCode?: number }).statusCode;
      // Iscrizione scaduta o revocata dal telefono: la togliamo.
      if (codice === 404 || codice === 410) await db.from("push_subscriptions").delete().eq("id", t.id);
      else console.error("Invio non riuscito", codice, (e as Error).message);
    }
  }));
  return json({ inviate });
});
