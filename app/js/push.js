// Push-Meldungen im Browser an- und abmelden.
//
// Der Browser meldet sich beim Push-Dienst seines Herstellers an und
// bekommt eine Adresse. Diese Adresse liegt in der Datenbank. Geschickt
// werden die Meldungen von der Edge-Funktion push-senden, ausgeloest von
// der Datenbank, nicht von dieser App.
//
// Auf dem iPhone geht das erst, wenn die App auf dem Startbildschirm
// liegt. Das steht so auch im Hinweistext.

import { h, meldung } from './core.js';
import { konfig } from './konfig.js';
import { daten, mitDatenbank } from './data.js';

/** Wandelt den VAPID-Schluessel von base64url in Bytes. */
function schluesselBytes(b64) {
  const voll = (b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  const roh = atob(voll);
  const bytes = new Uint8Array(roh.length);
  for (let i = 0; i < roh.length; i++) bytes[i] = roh.charCodeAt(i);
  return bytes;
}

function b64(puffer) {
  const bytes = new Uint8Array(puffer);
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

/** Kann dieses Geraet ueberhaupt Meldungen bekommen? */
export function pushMoeglich() {
  return Boolean(
    mitDatenbank &&
    konfig.push.vapidOeffentlich &&
    typeof navigator !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

/** Auf dem iPhone braucht es die App auf dem Startbildschirm. */
export function alsAppNoetig() {
  const iOS = /iPhone|iPad|iPod/.test(navigator.userAgent);
  const alsApp = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  return iOS && !alsApp;
}

async function anmeldung() {
  const reg = await navigator.serviceWorker.ready;
  return await reg.pushManager.getSubscription();
}

/** 'unmoeglich' | 'blockiert' | 'an' | 'aus' */
export async function pushStand() {
  if (!pushMoeglich()) return 'unmoeglich';
  if (Notification.permission === 'denied') return 'blockiert';
  try {
    return (await anmeldung()) ? 'an' : 'aus';
  } catch {
    return 'aus';
  }
}

/**
 * Fragt nach der Erlaubnis und meldet das Geraet an. Gibt den neuen
 * Stand zurueck.
 */
export async function pushAnschalten() {
  if (!pushMoeglich()) return 'unmoeglich';

  const erlaubnis = Notification.permission === 'granted'
    ? 'granted'
    : await Notification.requestPermission();
  if (erlaubnis !== 'granted') return erlaubnis === 'denied' ? 'blockiert' : 'aus';

  const reg = await navigator.serviceWorker.ready;
  let abo = await reg.pushManager.getSubscription();
  if (!abo) {
    abo = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: schluesselBytes(konfig.push.vapidOeffentlich)
    });
  }

  await daten.pushAnmelden({
    endpunkt: abo.endpoint,
    p256dh: b64(abo.getKey('p256dh')),
    auth: b64(abo.getKey('auth')),
    geraet: navigator.platform || ''
  });
  return 'an';
}

/** Meldet dieses Geraet wieder ab. */
export async function pushAusschalten() {
  if (!pushMoeglich()) return 'unmoeglich';
  const abo = await anmeldung();
  if (!abo) return 'aus';
  const endpunkt = abo.endpoint;
  try { await abo.unsubscribe(); } catch { /* war schon weg */ }
  try { await daten.pushAbmelden(endpunkt); } catch { /* steht dann noch in der Tabelle */ }
  return 'aus';
}

/**
 * Fertiger Schalter fuer das Profil und das Portal. Gibt null zurueck,
 * wenn dieses Geraet keine Meldungen kann. Dann steht gar nichts da.
 */
export function pushSchalter({ titel, hinweis }) {
  if (!pushMoeglich()) return null;

  const stand = h('p', { class: 'klein gedimmt', text: 'Wird geprüft…' });
  const knopf = h('button', { class: 'knopf knopf-rand', type: 'button', text: 'Einschalten' });
  const block = h('div', { class: 'block', style: 'gap:8px' },
    h('h2', { class: 't3', text: titel }),
    h('p', { class: 'klein gedimmt', text: hinweis }),
    stand,
    h('div', null, knopf)
  );

  const zeigen = (s) => {
    knopf.disabled = s === 'blockiert';
    if (s === 'an') {
      stand.textContent = 'Meldungen sind auf diesem Gerät eingeschaltet.';
      knopf.textContent = 'Ausschalten';
    } else if (s === 'blockiert') {
      stand.textContent = 'Der Browser hat Meldungen gesperrt. Das lässt sich nur in den Einstellungen des Browsers ändern.';
      knopf.textContent = 'Einschalten';
    } else if (alsAppNoetig()) {
      stand.textContent = 'Auf dem iPhone erst, wenn die App auf dem Startbildschirm liegt.';
      knopf.textContent = 'Einschalten';
    } else {
      stand.textContent = 'Meldungen sind aus.';
      knopf.textContent = 'Einschalten';
    }
  };

  pushStand().then(zeigen);

  knopf.addEventListener('click', async () => {
    knopf.disabled = true;
    const vorher = knopf.textContent;
    knopf.textContent = 'Einen Moment…';
    try {
      const neu = vorher === 'Ausschalten' ? await pushAusschalten() : await pushAnschalten();
      zeigen(neu);
      if (neu === 'an') meldung('Meldungen eingeschaltet');
      if (neu === 'aus' && vorher === 'Ausschalten') meldung('Meldungen ausgeschaltet');
    } catch (e) {
      stand.textContent = e.message || 'Das hat nicht geklappt.';
      zeigen('aus');
    } finally {
      knopf.disabled = false;
    }
  });

  return block;
}
