// Notifiche push sul telefono: iscrizione e disiscrizione di questo dispositivo.
// L'invio lo fa il server (funzione "invia-push"), a ogni notifica nuova nella campanella.
import { supabase } from "./supabase";

/** La chiave pubblica VAPID (base64url) nel formato che vuole il browser. */
export function chiaveInByte(base64url) {
  const pad = "=".repeat((4 - (base64url.length % 4)) % 4);
  const b64 = (base64url + pad).replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b64);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

const iOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const installata = () => window.matchMedia?.("(display-mode: standalone)").matches || navigator.standalone === true;

/**
 * Stato su questo dispositivo:
 * "attivo" | "spento" | "bloccato" (permesso negato nel browser) |
 * "ios-installa" (su iPhone serve prima l'app sulla schermata Home) | "non-supportato".
 */
export async function statoPush() {
  if (iOS() && !installata()) return "ios-installa";
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return "non-supportato";
  if (Notification.permission === "denied") return "bloccato";
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = reg && (await reg.pushManager.getSubscription());
  return sub ? "attivo" : "spento";
}

async function registrazione() {
  return (await navigator.serviceWorker.getRegistration()) || navigator.serviceWorker.register("/sw.js").then(() => navigator.serviceWorker.ready);
}

async function chiavePubblica() {
  const { data } = await supabase.rpc("push_chiave_pubblica");
  if (data) return data;
  const { data: r, error } = await supabase.functions.invoke("invia-push", { body: { azione: "chiave" } });
  if (error || !r?.chiave) throw new Error("Non riesco a preparare le notifiche, riprova tra poco.");
  return r.chiave;
}

/** Chiede il permesso e iscrive questo telefono. Restituisce il nuovo stato. */
export async function attivaPush() {
  const permesso = await Notification.requestPermission();
  if (permesso !== "granted") return permesso === "denied" ? "bloccato" : "spento";
  const reg = await registrazione();
  const chiave = await chiavePubblica();
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: chiaveInByte(chiave) });
  const j = sub.toJSON();
  const { error } = await supabase.from("push_subscriptions").upsert(
    { endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, user_agent: navigator.userAgent.slice(0, 200) },
    { onConflict: "endpoint" },
  );
  if (error) throw new Error(error.message);
  return "attivo";
}

/** Toglie questo telefono dalle notifiche. */
export async function disattivaPush() {
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = reg && (await reg.pushManager.getSubscription());
  if (sub) {
    await supabase.from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
    await sub.unsubscribe();
  }
  return "spento";
}
