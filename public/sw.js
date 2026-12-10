// Service worker di Quadra: tiene una copia dell'app sul telefono, così si apre anche senza rete.
// Le pagine si chiedono prima alla rete (sempre la versione nuova), i file dell'app (con l'hash nel nome)
// si prendono dalla copia. I dati (Supabase, Google) non passano di qui.
// v2: nuove icone e nome Quadra (le vecchie copie si cancellano all'attivazione).
const CACHE = "quadra-app-v2";

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(["/", "/manifest.json", "/icon-192.png"])).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((chiavi) => Promise.all(chiavi.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Navigazione: rete prima, poi la copia della pagina principale (l'app è una sola pagina).
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req).then((res) => {
        const copia = res.clone();
        caches.open(CACHE).then((c) => c.put("/", copia));
        return res;
      }).catch(() => caches.match("/")),
    );
    return;
  }

  // File dell'app e immagini: la copia se c'è, altrimenti rete (e la si conserva).
  if (url.pathname.startsWith("/assets/") || /\.(png|ico|svg|woff2?|json)$/.test(url.pathname)) {
    event.respondWith(
      caches.match(req).then((trovato) => trovato || fetch(req).then((res) => {
        if (res.ok) { const copia = res.clone(); caches.open(CACHE).then((c) => c.put(req, copia)); }
        return res;
      })),
    );
  }
});

// ---------- Notifiche push ----------
// Le manda la funzione "invia-push" del server: { titolo, testo, url, tag }.
self.addEventListener("push", (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch { d = { titolo: "Quadra", testo: event.data ? event.data.text() : "" }; }
  event.waitUntil(self.registration.showNotification(d.titolo || "Quadra", {
    body: d.testo || "",
    icon: "/icon-192.png",
    badge: "/favicon-32.png",
    tag: d.tag || undefined,
    data: { url: d.url || "/app" },
  }));
});

// Tocco sulla notifica: se l'app è già aperta la porta in primo piano su quella pagina, altrimenti la apre.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL((event.notification.data && event.notification.data.url) || "/app", self.location.origin).href;
  event.waitUntil((async () => {
    const finestre = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const f of finestre) {
      if (new URL(f.url).origin === self.location.origin) {
        await f.focus();
        if ("navigate" in f) await f.navigate(url);
        return;
      }
    }
    await self.clients.openWindow(url);
  })());
});
