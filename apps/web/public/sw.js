/* Service worker del Bollettino di Rotta.
 * Scopo: a bordo il segnale va e viene. Se la rete manca, la pagina della rotta si apre
 * con l'ultima previsione che si era scaricata, con la sua ora di aggiornamento ben
 * visibile nella pagina. I dati dal vivo (navi, calcolo per un orario) non si tengono
 * mai in memoria: un dato vecchio lì sarebbe fuorviante. */
const PAGES = "pagine-v1";
const STATIC = "statici-v1";
const KEEP = [PAGES, STATIC];

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !KEEP.includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

const OFFLINE = `<!doctype html><html lang="it"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Senza connessione</title><body style="font-family:system-ui,sans-serif;background:#08121a;color:#e9f0f3;display:grid;place-items:center;min-height:100vh;margin:0;padding:24px;text-align:center"><main><h1 style="font-size:1.4rem">Senza connessione</h1><p style="color:#9fb3c1">Non ho ancora una previsione salvata per questa pagina. Riprova quando torna il segnale.</p></main></body></html>`;

function timeout(ms) {
  return new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), ms));
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/account") || url.pathname.startsWith("/accedi")) return;

  // Pagine: prima la rete (con un limite di tempo), poi l'ultima copia salvata.
  if (request.mode === "navigate") {
    event.respondWith(
      Promise.race([fetch(request), timeout(6000)])
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(PAGES).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(async () => {
          const cached = await caches.match(request);
          return cached ?? new Response(OFFLINE, { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } });
        }),
    );
    return;
  }

  // File statici con nome a impronta: non cambiano mai, si tengono.
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    event.respondWith(
      caches.match(request).then(
        (hit) =>
          hit ??
          fetch(request).then((response) => {
            if (response.ok) {
              const copy = response.clone();
              caches.open(STATIC).then((cache) => cache.put(request, copy));
            }
            return response;
          }),
      ),
    );
  }
});
