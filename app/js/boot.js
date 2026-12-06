// Start: Thema, Karte, Router und das Gerüst für Handy und Desktop.

import {
  h, $, erstelleZustand, erstelleRouter, ablage, meldung, zeichen, seitenKopf, leerZustand
} from './core.js';
import { daten } from './data.js';
import { Hauptkarte, karteWeg, SCHWEIZ } from './map.js';
import {
  korb, ansichtEntdecken, ansichtTruck, ansichtWarenkorb, ansichtBestellung,
  ansichtBestellungen, ansichtProfil, ansichtImpressum, ansichtDatenschutz,
  ansichtBedingungen,
  fehlerAnsicht, standortFenster, suchText, sucheSetzen
} from './customer.js';
import { ansichtPortal } from './truck.js';
import { ansichtAdmin } from './admin.js';

const HANDY_BIS = 720;

const zustand = erstelleZustand({
  ort: null,
  gewaehlt: null,
  art: window.innerWidth <= HANDY_BIS ? 'handy' : 'desktop',
  thema: 'hell'
});

let karte = null;
let router = null;
let nachAnzeigeListe = [];
let letzteAnsicht = null;
let miniKarten = [];

/* ---------- Thema ---------- */

function themaBerechnen() {
  const wahl = ablage.lies('thema', 'auto');
  if (wahl === 'hell' || wahl === 'dunkel') return wahl;
  return matchMedia('(prefers-color-scheme: dark)').matches ? 'dunkel' : 'hell';
}

function themaAnwenden() {
  const t = themaBerechnen();
  document.documentElement.dataset.thema = t;
  const farbe = t === 'dunkel' ? '#000000' : '#ffffff';
  for (const el of document.querySelectorAll('meta[name="theme-color"]')) el.setAttribute('content', farbe);
  if (zustand.get().thema !== t) {
    zustand.setze({ thema: t });
    if (karte) karte.themaSetzen(t);
  }
  return t;
}

function themaSetzen(wahl) {
  ablage.schreib('thema', wahl);
  themaAnwenden();
}

/* ---------- Gerüst ---------- */

function artBestimmen() {
  const art = window.innerWidth <= HANDY_BIS ? 'handy' : 'desktop';
  if (art !== zustand.get().art) {
    zustand.setze({ art });
    document.body.dataset.art = art;
    if (karte?.karte) setTimeout(() => karte.karte.resize(), 60);
    return true;
  }
  document.body.dataset.art = art;
  return false;
}

/* ---------- Blatt (Handy, drei Stufen) ---------- */

const STUFEN = ['klein', 'mitte', 'gross'];

function blattStufe(stufe) {
  const blatt = $('#blatt');
  if (!blatt) return;
  const s = STUFEN.includes(stufe) ? stufe : 'mitte';
  blatt.dataset.stufe = s;
  ablage.schreib('blatt-stufe', s);
  umschalterZeichnen();
}

/* Knopf "Liste" und "Karte" auf dem Handy, wie bei bekannten Karten-Apps.
   Er wechselt zwischen ganzer Liste und Karte mit kleinem Blatt. Ziehen am
   Griff geht weiter, der Knopf ist nur der Weg, den jeder sofort findet. */
function umschalterZeichnen() {
  let knopf = $('#umschalter');
  if (!knopf) {
    knopf = h('button', { id: 'umschalter', type: 'button', class: 'umschalter' });
    knopf.addEventListener('click', () => {
      blattStufe($('#blatt')?.dataset.stufe === 'gross' ? 'klein' : 'gross');
    });
    document.body.append(knopf);
  }
  const route = router ? router.jetzt().name : 'start';
  const zeigen = zustand.get().art === 'handy' && route === 'start' && !korb.anzahl()
    && $('#blatt') && !$('#blatt').hidden;
  knopf.hidden = !zeigen;
  if (!zeigen) return;
  const gross = $('#blatt').dataset.stufe === 'gross';
  knopf.replaceChildren(zeichen(gross ? 'karte' : 'liste', 17), h('span', { text: gross ? 'Karte' : 'Liste' }));
  knopf.setAttribute('aria-label', gross ? 'Karte zeigen' : 'Liste zeigen');
}

function blattZiehenEinrichten() {
  const blatt = $('#blatt');
  const griff = $('#blatt-griff');
  if (!blatt || !griff) return;

  let startY = 0;
  let startVerschub = 0;
  let zieht = false;

  const hoehe = () => blatt.getBoundingClientRect().height || window.innerHeight;
  const verschubFuer = (stufe) => {
    const hh = hoehe();
    if (stufe === 'gross') return 0;
    if (stufe === 'mitte') return hh * 0.48;
    return Math.max(0, hh - 196);
  };

  const runter = (e) => {
    const y = e.touches ? e.touches[0].clientY : e.clientY;
    startY = y;
    startVerschub = verschubFuer(blatt.dataset.stufe || 'mitte');
    zieht = true;
    blatt.classList.add('zieht');
    griff.setPointerCapture?.(e.pointerId);
  };
  const bewegen = (e) => {
    if (!zieht) return;
    const y = e.touches ? e.touches[0].clientY : e.clientY;
    const neu = Math.max(0, Math.min(hoehe() - 120, startVerschub + (y - startY)));
    blatt.style.setProperty('--blatt-y', `${neu}px`);
    e.preventDefault();
  };
  const hoch = () => {
    if (!zieht) return;
    zieht = false;
    blatt.classList.remove('zieht');
    const jetzt = parseFloat(blatt.style.getPropertyValue('--blatt-y')) || 0;
    blatt.style.removeProperty('--blatt-y');
    let beste = 'mitte';
    let abstand = Infinity;
    for (const s of STUFEN) {
      const d = Math.abs(verschubFuer(s) - jetzt);
      if (d < abstand) { abstand = d; beste = s; }
    }
    blattStufe(beste);
  };

  griff.addEventListener('pointerdown', runter);
  griff.addEventListener('pointermove', bewegen);
  griff.addEventListener('pointerup', hoch);
  griff.addEventListener('pointercancel', hoch);
  griff.addEventListener('click', () => {
    const i = STUFEN.indexOf(blatt.dataset.stufe || 'mitte');
    blattStufe(STUFEN[(i + 1) % STUFEN.length]);
  });
  griff.addEventListener('keydown', (e) => {
    const i = STUFEN.indexOf(blatt.dataset.stufe || 'mitte');
    if (e.key === 'ArrowUp') { blattStufe(STUFEN[Math.min(2, i + 1)]); e.preventDefault(); }
    if (e.key === 'ArrowDown') { blattStufe(STUFEN[Math.max(0, i - 1)]); e.preventDefault(); }
  });
}

/* ---------- Zusammenhang für die Ansichten ---------- */

const ctx = {
  get art() { return zustand.get().art; },
  zustand,
  get router() { return router; },
  thema: () => zustand.get().thema,
  themaSetzen,
  nachAnzeige: (f) => nachAnzeigeListe.push(f),
  neuZeichnen: () => zeichnen(router.jetzt()),
  karteWaehlen: (id) => karte?.waehle(id),
  kartePunkte: (punkte) => karte?.setzePunkte(punkte),
  blattGross: () => { if (zustand.get().art === 'handy') blattStufe('gross'); },
  karteFliegen: (ort) => karte?.flieg(ort),
  ortAufKarteWaehlen: () => {
    karte?.ortWaehlenStarten();
    if (zustand.get().art === 'handy') blattStufe('klein');
  },
  korbGeaendert: () => leisteZeichnen(),
  sucheGeleert: () => { if (oben) oben.feld.value = ''; }
};

/* ---------- Leiste unten ---------- */

const LEISTE = [
  ['', 'Entdecken', 'karte'],
  ['bestellungen', 'Bestellungen', 'beutel'],
  ['profil', 'Profil', 'person']
];

function leisteZeichnen() {
  obenZeichnen();
  umschalterZeichnen();
  const leiste = $('#leiste');
  if (!leiste) return;
  const jetzt = router ? router.jetzt() : { name: 'start' };
  const aktiv = jetzt.name === 'start' ? '' : jetzt.name;
  setzeKinder(leiste,
    ...LEISTE.map(([ziel, titel, bild]) => h('a', {
      href: `#/${ziel}`,
      'aria-current': aktiv === ziel ? 'page' : null
    }, zeichen(bild), h('span', { text: titel })))
  );
}

/* ---------- Leiste oben (Desktop) ---------- */

// Aufbau wie bei bekannten Liefer-Apps: Marke, Standort, Suche, dann
// Bestellungen, Konto und Warenkorb. Sie wird einmal gebaut und danach nur
// nachgefuehrt, damit die Suche beim Tippen den Fokus behaelt.
let oben = null;

function obenBauen() {
  const halter = $('#oben');
  if (!halter) return null;
  const marke = h('a', { class: 'oben-marke', href: '#/', text: 'Truckify' });
  const ort = h('button', {
    class: 'oben-ort', type: 'button', onclick: () => standortFenster(ctx)
  });
  const feld = h('input', {
    class: 'feld', type: 'search', placeholder: 'Wägeli oder Gericht suchen',
    autocomplete: 'off', 'aria-label': 'Wägeli durchsuchen', maxlength: '80'
  });
  feld.value = suchText();
  feld.addEventListener('input', () => {
    if (router.jetzt().name !== 'start') {
      sucheSetzen(feld.value);
      router.geh('');
    } else {
      sucheSetzen(feld.value);
    }
  });
  const suche = h('label', { class: 'oben-suche such-zeile' },
    h('span', { class: 'such-bild' }, zeichen('suchen', 17)), feld);
  const bestellungen = h('a', { class: 'oben-link', href: '#/bestellungen', text: 'Bestellungen' });
  const konto = h('a', { class: 'oben-link', href: '#/profil' });
  const warenkorb = h('a', { class: 'oben-korb', href: '#/warenkorb' });
  const thema = h('button', {
    class: 'knopf-rund', type: 'button',
    onclick: () => { themaSetzen(zustand.get().thema === 'dunkel' ? 'hell' : 'dunkel'); ctx.neuZeichnen(); }
  });
  halter.replaceChildren(marke, ort, suche,
    h('nav', { class: 'oben-rechts', 'aria-label': 'Hauptnavigation' }, bestellungen, konto, warenkorb, thema));
  return { feld, ort, bestellungen, konto, warenkorb, thema };
}

function obenZeichnen() {
  if (!oben) oben = obenBauen();
  if (!oben || !router) return;
  const name = router.jetzt().name;
  const o = zustand.get().ort;
  oben.ort.replaceChildren(zeichen('standort', 16),
    h('span', { class: 'kappen', text: o ? (o.name || 'Mein Standort') : 'Standort' }),
    h('span', { class: 'oben-pfeil' }, zeichen('runter', 14)));
  oben.ort.setAttribute('aria-label', o ? `Standort: ${o.name || 'Mein Standort'}, ändern` : 'Standort wählen');

  oben.bestellungen.setAttribute('aria-current', name === 'bestellungen' || name === 'bestellung' ? 'page' : 'false');
  oben.konto.textContent = daten.angemeldet() ? 'Profil' : 'Anmelden';
  oben.konto.setAttribute('aria-current', name === 'profil' ? 'page' : 'false');

  // Die Zahl steht im Text des Knopfs, nicht in einem roten Abzeichen:
  // sie ist eine Auskunft, keine Meldung.
  const n = korb.anzahl();
  oben.warenkorb.replaceChildren(zeichen('beutel', 18),
    h('span', { text: n ? `Warenkorb · ${n}` : 'Warenkorb' }));
  oben.warenkorb.classList.toggle('oben-korb-voll', n > 0);
  oben.warenkorb.setAttribute('aria-current', name === 'warenkorb' ? 'page' : 'false');

  const dunkel = zustand.get().thema === 'dunkel';
  oben.thema.replaceChildren(zeichen(dunkel ? 'sonne' : 'mond'));
  oben.thema.setAttribute('aria-label', dunkel ? 'Hell darstellen' : 'Dunkel darstellen');

  if (document.activeElement !== oben.feld && oben.feld.value !== suchText()) oben.feld.value = suchText();
}

/* ---------- Ansicht zeichnen ---------- */

/** Setzt die Kinder eines Elements. null und false werden ausgelassen. */
function setzeKinder(el, ...kinder) {
  el.replaceChildren(...kinder.flat(3).filter((k) => k !== null && k !== undefined && k !== false));
}

function haltersLeeren() {
  for (const k of miniKarten) karteWeg(k?.karte || k);
  miniKarten = [];
  nachAnzeigeListe = [];
}

async function ansichtFuer(route) {
  const { name, arg } = route;
  try {
    if (name === 'start') return await ansichtEntdecken(ctx);
    if (name === 'truck' && arg) return await ansichtTruck(ctx, arg);
    if (name === 'warenkorb') return await ansichtWarenkorb(ctx);
    if (name === 'bestellung' && arg) return await ansichtBestellung(ctx, arg);
    if (name === 'bestellungen') return await ansichtBestellungen(ctx);
    if (name === 'profil') return await ansichtProfil(ctx);
    if (name === 'portal') return await ansichtPortal(ctx, arg || 'bestellungen');
    if (name === 'admin') return await ansichtAdmin(ctx, arg || 'plaetze');
    if (name === 'impressum') return ansichtImpressum(ctx);
    if (name === 'datenschutz') return ansichtDatenschutz(ctx);
    if (name === 'bedingungen') return ansichtBedingungen(ctx);
    return fehlerAnsicht(ctx, 'Seite nicht gefunden', 'Diese Adresse gibt es nicht.');
  } catch (e) {
    console.error('Ansicht fehlgeschlagen', e);
    return fehlerAnsicht(ctx, 'Etwas ist schiefgelaufen', e.message || 'Unbekannter Fehler');
  }
}

let laeuft = 0;

async function zeichnen(route) {
  const eigene = ++laeuft;
  haltersLeeren();

  const ansicht = await ansichtFuer(route);
  if (eigene !== laeuft) return;
  letzteAnsicht = { route, ansicht };

  const art = zustand.get().art;
  const vollseite = $('#vollseite');
  const breitseite = $('#breitseite');
  const blattRumpf = $('#blatt-rumpf');
  const seiteKarte = $('#seiten-karte');
  const kartenHalter = $('#karte-halter');

  zustand.setze({ gewaehlt: ansicht.gewaehlt || null });

  // Karte: Punkte setzen oder letzte behalten
  if (ansicht.kartenPunkte) {
    karte?.setzePunkte(ansicht.kartenPunkte);
  }
  karte?.waehle(ansicht.gewaehlt || null, { fliegen: false });
  if (ansicht.kartenFokus) karte?.flieg(ansicht.kartenFokus, 15);

  // Breite Ansichten liegen auf dem Desktop auf einer eigenen Flaeche,
  // auf dem Handy auf der gewoehnlichen Vollseite.
  const breit = ansicht.art === 'breit' && art === 'desktop';
  const voll = ansicht.art !== 'entdecken' && art === 'handy';
  if (kartenHalter) kartenHalter.style.visibility = breit ? 'hidden' : 'visible';

  // Alles verstecken, was gerade nicht gebraucht wird. Sonst bleibt es
  // fuer Tastatur und Vorleseprogramme erreichbar, obwohl es verdeckt ist.
  vollseite.hidden = true;
  breitseite.hidden = true;
  const seiteHalter = $('#seite');
  const blattHalter = $('#blatt');
  if (seiteHalter) seiteHalter.hidden = breit;
  if (blattHalter) blattHalter.hidden = voll;
  document.body.dataset.breit = breit ? 'ja' : 'nein';
  document.body.dataset.voll = voll ? 'ja' : 'nein';

  const kopf = (wahl, zurueck) => seitenKopf({
    titel: wahl.titel,
    alsTitel: wahl.kopfTitel,
    zurueck: zurueck ? () => router.zurueck() : null,
    werkzeuge: null
  });

  // Steht der gleiche Titel in der Kopfzeile und noch einmal als Überschrift,
  // sieht das doppelt aus. Auf dem Handy traegt die Kopfzeile den Titel, auf
  // dem Desktop die Überschrift ueber dem Inhalt.
  let grossTitel = null;
  const doppeltWeg = (el, titel, wer) => {
    const t = el.firstElementChild;
    const doppelt = t && t.tagName === 'H1' &&
      t.textContent.trim() === String(titel || '').trim();
    if (!doppelt) {
      // Steht der Titel weiter unten noch einmal gross, zeigt die Kopfzeile
      // ihn erst, wenn er weggescrollt ist. So machen es die Apps auf dem
      // iPhone, und der Name steht nie zweimal nebeneinander.
      const gross = [...el.querySelectorAll('h1')].find((x) => x.textContent.trim() === String(titel || '').trim());
      if (gross) grossTitel = gross;
      return { titel, kopfTitel: false };
    }
    if (wer === 'handy') { t.remove(); return { titel, kopfTitel: true }; }
    return { titel: '', kopfTitel: false };
  };

  if (breit) {
    breitseite.hidden = false;
    setzeKinder(breitseite,
      kopf(doppeltWeg(ansicht.el, ansicht.titel, 'desktop'), true),
      h('div', { class: 'breit-rumpf' }, h('div', { class: 'breit-innen' }, ansicht.el))
    );
    breitseite.querySelector('.breit-rumpf').scrollTop = 0;
  } else if (art === 'handy') {
    if (!voll) {
      blattRumpf.replaceChildren(h('div', { class: 'sicht-pad' }, ansicht.el));
      blattRumpf.scrollTop = 0;
      if (route.name === 'start') blattStufe(ablage.lies('blatt-stufe', 'mitte'));
      else blattStufe('gross');
    } else {
      vollseite.hidden = false;
      setzeKinder(vollseite,
        kopf(doppeltWeg(ansicht.el, ansicht.titel, 'handy'), ansicht.zurueck),
        h('div', { class: 'seiten-rumpf' }, ansicht.el)
      );
      vollseite.querySelector('.seiten-rumpf').scrollTop = 0;
    }
  } else {
    // Die drei Reiter teilen sich Kopfzeile und Leiste unten. Fehlte die
    // Leiste auf Bestellungen und Profil, kam man von dort nicht mehr weg.
    // Marke, Standort und Navigation stehen in der Leiste oben. Die drei
    // Reiter brauchen darum keine eigene Kopfzeile, die anderen Seiten
    // einen Kopf mit Zurueck.
    const reiter = ansicht.art === 'entdecken';
    setzeKinder(seiteKarte,
      reiter ? null : kopf(doppeltWeg(ansicht.el, ansicht.titel, 'handy'), ansicht.zurueck),
      h('div', { class: 'seiten-rumpf' }, ansicht.el)
    );
    seiteKarte.querySelector('.seiten-rumpf').scrollTop = 0;
  }

  if (grossTitel) {
    const rumpf = grossTitel.closest('.seiten-rumpf');
    const kopfTitel = rumpf?.parentElement.querySelector(':scope > .seiten-kopf .titel');
    if (kopfTitel && rumpf) {
      kopfTitel.classList.add('titel-still');
      new IntersectionObserver(([e]) => {
        kopfTitel.classList.toggle('titel-still', e.isIntersecting);
      }, { root: rumpf }).observe(grossTitel);
    }
  }

  leisteZeichnen();

  // Mini-Karten und andere Nacharbeiten
  const arbeiten = nachAnzeigeListe;
  nachAnzeigeListe = [];
  requestAnimationFrame(() => {
    for (const f of arbeiten) {
      try { const k = f(); if (k) miniKarten.push(k); } catch (e) { console.warn(e); }
    }
  });
}

/* ---------- Start ---------- */

/**
 * Abgebrochene Kachel-Anfragen entstehen, wenn eine Karte entfernt wird,
 * waehrend sie noch laedt. Das ist kein Fehler.
 */
function stilleAbbrueche() {
  addEventListener('unhandledrejection', (e) => {
    const name = e.reason?.name;
    if (name === 'AbortError' || name === 'TypeError' && /aborted/i.test(e.reason?.message || '')) {
      e.preventDefault();
    }
  });
}

/**
 * Die Daten kamen nicht. Das passiert, wenn die Datenbank nicht
 * erreichbar ist. Die Meldung muss auf beiden Geraeten sichtbar sein,
 * nicht nur im Blatt auf dem Handy.
 */
function startFehler(e) {
  const inhalt = () => h('div', { class: 'sicht-pad' },
    leerZustand(
      'Daten nicht geladen',
      navigator.onLine
        ? (e?.message || 'Die Verbindung zur Datenbank steht nicht.')
        : 'Keine Verbindung. Sobald das Netz wieder da ist, noch einmal versuchen.',
      h('button', {
        class: 'knopf knopf-haupt', type: 'button', onclick: () => location.reload()
      }, 'Nochmal versuchen')
    )
  );

  const blatt = $('#blatt');
  const seite = $('#seite');
  if (blatt) blatt.hidden = false;
  if (seite) seite.hidden = false;
  setzeKinder($('#blatt-rumpf'), inhalt());
  setzeKinder($('#seiten-karte'), inhalt());
  document.documentElement.classList.add('bereit');

  // Kommt das Netz zurueck, von selbst neu laden.
  addEventListener('online', () => location.reload(), { once: true });
}

async function los() {
  stilleAbbrueche();
  document.body.dataset.art = zustand.get().art;
  themaAnwenden();

  const gespeicherterOrt = ablage.lies('ort', null);
  if (gespeicherterOrt && Number.isFinite(gespeicherterOrt.lat)) zustand.setze({ ort: gespeicherterOrt });

  try {
    await daten.start();
  } catch (e) {
    console.error(e);
    startFehler(e);
    return;
  }

  // Karte
  karte = new Hauptkarte($('#karte'), {
    aufTruck: (id) => router.geh(`truck/${id}`),
    aufOrt: (o) => {
      const ort = { ...o, name: 'Punkt auf der Karte', quelle: 'karte' };
      zustand.setze({ ort });
      ablage.schreib('ort', ort);
      karte.zeigeIch(ort);
      meldung('Standort gesetzt');
      ctx.neuZeichnen();
    },
    aufLeer: () => {
      if (zustand.get().gewaehlt && router.jetzt().name === 'truck') router.geh('');
    }
  });
  karte.starten(zustand.get().thema);
  if (zustand.get().ort) {
    karte.zeigeIch(zustand.get().ort);
    karte.flieg(zustand.get().ort, 12.5);
  }

  blattZiehenEinrichten();
  blattStufe(ablage.lies('blatt-stufe', 'mitte'));

  router = erstelleRouter((route) => zeichnen(route));
  router.start();

  // Live-Updates aus der Datenschicht, gebuendelt.
  // Die Anmeldung zeichnet nicht selbst: dort navigiert der Aufrufer.
  let auffrischen;
  daten.anAenderung('alles', ({ name }) => {
    if (name === 'anmeldung') return;
    clearTimeout(auffrischen);
    auffrischen = setTimeout(() => {
      if (letzteAnsicht?.ansicht?.lebend || ['start', 'truck'].includes(router.jetzt().name)) {
        zeichnen(router.jetzt());
      }
    }, 60);
  });

  // Thema des Systems folgt, solange die Wahl auf auto steht
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (ablage.lies('thema', 'auto') === 'auto') { themaAnwenden(); ctx.neuZeichnen(); }
  });

  // Grösse
  let zeitgeber;
  addEventListener('resize', () => {
    clearTimeout(zeitgeber);
    zeitgeber = setTimeout(() => { if (artBestimmen()) ctx.neuZeichnen(); }, 140);
  });

  // Uhrzeit laeuft weiter: offen bis, in x Minuten
  setInterval(() => {
    if (['start', 'truck', 'bestellung', 'bestellungen'].includes(router.jetzt().name)) {
      zeichnen(router.jetzt());
    }
  }, 60000);

  document.documentElement.classList.add('bereit');

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    // Die Datenschicht wird erst beim Start nachgeladen, deshalb kann
    // "load" hier schon vorbei sein. Dann gleich anmelden.
    const anmelden = () => {
      navigator.serviceWorker.register('sw.js').catch(() => { /* ohne ist auch gut */ });
    };
    if (document.readyState === 'complete') anmelden();
    else addEventListener('load', anmelden, { once: true });
  }
}

los();
