// Service Worker: App-Dateien aus dem Speicher, Kartenkacheln aus dem Netz.

const VERSION = 'truckify-v11-3';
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
  './icons/icon.svg',
  './js/konfig.js',
  './js/core.js',
  './js/data.js',
  './js/data-basis.js',
  './js/data-demo.js',
  './js/data-supabase.js',
  './js/anmeldung.js',
  './js/foto.js',
  './js/map.js',
  './js/customer.js',
  './js/truck.js',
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
