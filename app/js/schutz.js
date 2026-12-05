// Schutz vor Missbrauch mit Cloudflare Turnstile.
//
// Ohne Sitekey in app/js/konfig.js passiert hier nichts. Mit Sitekey
// loest der Browser vor einer Bestellung und vor einem neuen Truck ein
// Raetsel bei Cloudflare. Der Nachweis geht an die Edge-Funktion
// turnstile-pruefen, die ihn nachprueft und in der Datenbank eine
// Freigabe eintraegt. Der Browser selbst kann nichts freigeben.
//
// Meistens sieht der Gast gar nichts: das Fenster erscheint nur, wenn
// Cloudflare es fuer noetig haelt.

import { h } from './core.js';
import { konfig } from './konfig.js';
import { daten, mitDatenbank } from './data.js';

const SKRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

/** Gilt die Freigabe noch? Wird im Browser nur gemerkt, nie geglaubt. */
let freiBis = 0;
let geladen = null;

export function schutzAn() {
  return Boolean(mitDatenbank && konfig.turnstile.sitekey);
}

function skriptLaden() {
  if (geladen) return geladen;
  geladen = new Promise((fertig, schief) => {
    if (window.turnstile) return fertig();
    const el = document.createElement('script');
    el.src = SKRIPT;
    el.async = true;
    el.onload = () => fertig();
    el.onerror = () => schief(new Error('Die Prüfung konnte nicht geladen werden.'));
    document.head.append(el);
  });
  return geladen;
}

/** Holt einen frischen Nachweis. Ein Nachweis gilt nur einmal. */
function nachweis() {
  return new Promise((fertig, schief) => {
    const halter = h('div', { class: 'schutz-halter' });
    document.body.append(halter);
    const weg = () => { try { halter.remove(); } catch { /* schon weg */ } };
    let id = null;
    const uhr = setTimeout(() => { weg(); schief(new Error('Die Prüfung hat zu lange gedauert.')); }, 30000);

    try {
      id = window.turnstile.render(halter, {
        sitekey: konfig.turnstile.sitekey,
        appearance: 'interaction-only',
        language: 'de',
        callback: (t) => { clearTimeout(uhr); weg(); fertig(t); },
        'error-callback': () => { clearTimeout(uhr); weg(); schief(new Error('Die Prüfung ist fehlgeschlagen.')); },
        'timeout-callback': () => { clearTimeout(uhr); weg(); schief(new Error('Die Prüfung ist abgelaufen.')); }
      });
    } catch (e) {
      clearTimeout(uhr);
      weg();
      schief(e);
      return;
    }
    // Nach dem Aufraeumen soll kein Widget zurueckbleiben.
    halter.dataset.id = String(id ?? '');
  });
}

/**
 * Vor einer Bestellung und vor einem neuen Truck aufrufen. Ohne Sitekey
 * kehrt die Funktion sofort zurueck.
 */
export async function schutzPruefen() {
  if (!schutzAn()) return true;
  if (Date.now() < freiBis) return true;

  await skriptLaden();
  const t = await nachweis();
  const antwort = await daten.turnstilePruefen(t);
  // Die Datenbank entscheidet, nicht diese Zeile. Sie merkt sich hier
  // nur, wann es sich lohnt, wieder zu fragen.
  freiBis = Date.now() + 20 * 60 * 1000;
  return antwort !== false;
}
