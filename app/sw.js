// Service Worker: App-Dateien aus dem Speicher, Kartenkacheln aus dem Netz.

const VERSION = 'truckify-v28';
// Beide Umsetzungen der Datenschicht liegen im Speicher, obwohl immer
// nur eine geladen wird. Sonst steht die App ohne Netz still, sobald
// die Konfiguration wechselt.
const SCHALE = [
  './',
  './index.html',
  './style.css',
  './manifest.webmanifest',
  './robots.txt',
  './lib/maplibre-gl.js',
  './lib/maplibre-gl.css',
  './lib/supabase.js',
  './schrift/inter-latin.woff2',
  './schrift/inter-latin-ext.woff2',
  './data/orte.json',
  './data/karte-ch.json',
  './icons/icon.svg',
  './js/konfig.js',
  './js/core.js',
  './js/data.js',
  './js/data-basis.js',
  './js/data-demo.js',
  './js/data-supabase.js',
  './js/anmeldung.js',
  './js/foto.js',
  './js/push.js',
  './js/install.js',
  './js/karte-ersatz.js',
  './js/schutz.js',
  './js/signal.js',
  './js/plaetze.js',
  './js/map.js',
  './js/customer.js',
  './js/truck.js',
  './js/qr.js',
  './js/admin.js',
  './js/boot.js'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(VERSION)
      .then((c) => Promise.allSettled(SCHALE.map((p) => c.add(new Request(p, { cache: 'reload' })))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((namen) => Promise.all(namen.filter((n) => n !== VERSION).map((n) => caches.delete(n))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const anfrage = e.request;
  if (anfrage.method !== 'GET') return;

  const url = new URL(anfrage.url);

  // Kartenkacheln: immer aus dem Netz, nie in diesen Speicher.
  if (url.origin !== location.origin) return;

  // Seitenaufrufe: Netz zuerst, bei Ausfall die gespeicherte Seite.
  if (anfrage.mode === 'navigate') {
    e.respondWith(
      fetch(anfrage).catch(() => caches.match('./index.html').then((a) => a || Response.error()))
    );
    return;
  }

  // Eigene Dateien: aus dem Speicher, im Hintergrund auffrischen.
  e.respondWith((async () => {
    const speicher = await caches.open(VERSION);
    const treffer = await speicher.match(anfrage);
    if (treffer) {
      fetch(anfrage).then((a) => { if (a.ok) speicher.put(anfrage, a.clone()); }).catch(() => {});
      return treffer;
    }
    try {
      const antwort = await fetch(anfrage);
      if (antwort.ok && url.origin === location.origin) speicher.put(anfrage, antwort.clone());
      return antwort;
    } catch {
      return Response.error();
    }
  })());
});

/* ---------- Push-Meldungen ---------- */

// Der Dienst schickt Titel, Text und den Weg in der App. Mehr steht nie
// in einer Meldung: sie laeuft ueber fremde Server.
self.addEventListener('push', (e) => {
  let d = { titel: 'Truckify', text: '', weg: '/' };
  try { if (e.data) d = { ...d, ...e.data.json() }; } catch { /* Text ohne JSON */ }
  e.waitUntil(self.registration.showNotification(String(d.titel).slice(0, 80), {
    body: String(d.text).slice(0, 160),
    icon: './icons/icon-192.png',
    badge: './icons/icon-192.png',
    tag: String(d.weg),
    data: { weg: String(d.weg) }
  }));
});

// Tippt jemand auf die Meldung: ein offenes Fenster nach vorne holen,
// sonst eines oeffnen.
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const weg = (e.notification.data && e.notification.data.weg) || '/';
  const ziel = new URL('./index.html#' + weg, self.location.href).href;
  e.waitUntil((async () => {
    const fenster = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const f of fenster) {
      if (f.url.startsWith(self.location.origin)) {
        await f.focus();
        if ('navigate' in f) { try { await f.navigate(ziel); } catch { /* egal */ } }
        return;
      }
    }
    await self.clients.openWindow(ziel);
  })());
});
