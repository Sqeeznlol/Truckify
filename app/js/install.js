// App auf dem Gerät installieren. Android und Desktop fragen der Browser
// selbst, über ein Ereignis. iPhone und iPad können das nicht, dort geht es
// nur von Hand über «Teilen» und «Zum Home-Bildschirm».

import { h, meldung } from './core.js';

let angebot = null;

// Muss früh stehen: Der Browser meldet sich kurz nach dem Laden ein einziges
// Mal. Verpasst man das Ereignis, gibt es keine zweite Gelegenheit.
addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  angebot = e;
  dispatchEvent(new CustomEvent('truckify:install'));
});

addEventListener('appinstalled', () => {
  angebot = null;
  dispatchEvent(new CustomEvent('truckify:install'));
});

/** Läuft die App schon als eigenes Fenster? */
export function alsAppInstalliert() {
  return matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
}

/** iPhone oder iPad: dort gibt es kein Ereignis, nur den Weg von Hand. */
function istApple() {
  const ua = navigator.userAgent;
  return /iPhone|iPad|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

/**
 * Block fürs Profil. Gibt null zurück, wenn es nichts zu sagen gibt: schon
 * installiert, oder ein Browser, der das gar nicht kann.
 */
export function installBlock() {
  if (alsAppInstalliert()) return null;

  if (angebot) {
    const knopf = h('button', { class: 'knopf knopf-rand knopf-breit', type: 'button', text: 'App installieren' });
    knopf.addEventListener('click', async () => {
      const e = angebot;
      if (!e) return;
      angebot = null;
      knopf.disabled = true;
      try {
        await e.prompt();
        const { outcome } = await e.userChoice;
        if (outcome !== 'accepted') meldung('Abgebrochen');
      } catch { meldung('Installieren hat nicht geklappt', 'fehler'); }
    });
    return h('div', { class: 'block', style: 'gap:8px' },
      h('h2', { class: 't3', text: 'Als App' }),
      h('p', { class: 'klein gedimmt', text: 'Startet ohne Browserleiste und lädt schneller.' }),
      knopf
    );
  }

  if (istApple()) {
    return h('div', { class: 'block', style: 'gap:8px' },
      h('h2', { class: 't3', text: 'Als App' }),
      h('p', { class: 'klein gedimmt', text: 'In Safari unten auf Teilen tippen, dann «Zum Home-Bildschirm».' })
    );
  }

  return null;
}
