// Grundhilfen: Text maskieren, Formate, Distanz, Zustand, Router, DOM.

/* ---------- Text und Formate ---------- */

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** Maskiert jeden fremden Text vor der Anzeige. */
export function esc(wert) {
  if (wert === null || wert === undefined) return '';
  return String(wert).replace(/[&<>"']/g, (z) => ESC[z]);
}

/** CHF 1'250.00 */
export function chf(rappen) {
  const n = Math.round(Number(rappen) || 0);
  const vor = Math.floor(Math.abs(n) / 100);
  const nach = String(Math.abs(n) % 100).padStart(2, '0');
  const grup = String(vor).replace(/\B(?=(\d{3})+(?!\d))/g, "'");
  return `${n < 0 ? '-' : ''}CHF ${grup}.${nach}`;
}

/** "12.50" aus Rappen, für Eingabefelder. */
export function frankenText(rappen) {
  return (Math.round(Number(rappen) || 0) / 100).toFixed(2);
}

/** "12.50" oder "12,50" zu Rappen. Gibt null bei Unsinn. */
export function zuRappen(text) {
  const s = String(text ?? '').trim().replace(/[\s']/g, '').replace(',', '.');
  if (!/^\d{1,5}(\.\d{1,2})?$/.test(s)) return null;
  return Math.round(parseFloat(s) * 100);
}

const PAD = (n) => String(n).padStart(2, '0');

/** TT.MM.JJJJ */
export function datum(wert) {
  const d = new Date(wert);
  if (Number.isNaN(d.getTime())) return '';
  return `${PAD(d.getDate())}.${PAD(d.getMonth() + 1)}.${d.getFullYear()}`;
}

/** 24 Stunden, HH:MM */
export function uhr(wert) {
  const d = new Date(wert);
  if (Number.isNaN(d.getTime())) return '';
  return `${PAD(d.getHours())}:${PAD(d.getMinutes())}`;
}

/** JJJJ-MM-TT für Datenfelder. */
export function isoTag(wert = new Date()) {
  const d = new Date(wert);
  return `${d.getFullYear()}-${PAD(d.getMonth() + 1)}-${PAD(d.getDate())}`;
}

const WOCHENTAGE = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];

/** "Dienstag" zu einem ISO-Tag. */
export function wochentag(iso) {
  const d = new Date(`${iso}T12:00:00`);
  return Number.isNaN(d.getTime()) ? '' : WOCHENTAGE[d.getDay()];
}

/** "heute", "morgen" oder TT.MM.JJJJ */
export function tagName(iso) {
  const heute = isoTag();
  if (iso === heute) return 'heute';
  const m = new Date();
  m.setDate(m.getDate() + 1);
  if (iso === isoTag(m)) return 'morgen';
  return datum(`${iso}T12:00:00`);
}

/** "in 12 Min." oder "vor 3 Min." */
export function relativ(wert) {
  const ms = new Date(wert).getTime() - Date.now();
  const min = Math.round(ms / 60000);
  if (Math.abs(min) < 1) return 'jetzt';
  if (min > 0) return min < 60 ? `in ${min} Min.` : `in ${Math.round(min / 60)} Std.`;
  const v = -min;
  return v < 60 ? `vor ${v} Min.` : `vor ${Math.round(v / 60)} Std.`;
}

/** Luftlinie in Metern. */
export function distanz(a, b) {
  if (!a || !b) return null;
  const R = 6371000;
  const r = Math.PI / 180;
  const dLat = (b.lat - a.lat) * r;
  const dLon = (b.lon - a.lon) * r;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}

/** 850 m oder 12.4 km */
export function distanzText(meter) {
  if (meter === null || meter === undefined) return '';
  if (meter < 1000) return `${Math.round(meter / 10) * 10} m`;
  if (meter < 10000) return `${(meter / 1000).toFixed(1)} km`;
  return `${Math.round(meter / 1000)} km`;
}

/** Minuten zu Fuss, 4.5 km/h. */
export function gehzeit(meter) {
  if (meter === null || meter === undefined) return '';
  const min = Math.max(1, Math.round(meter / 75));
  return min < 90 ? `${min} Min. zu Fuss` : '';
}

/** Vergleichsform ohne Akzente und Grossschreibung. */
export function schluessel(text) {
  return String(text ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim();
}

/** HH:MM eines Tages zu Date. */
export function zeitAmTag(iso, hhmm) {
  const [h, m] = String(hhmm ?? '').split(':').map(Number);
  const d = new Date(`${iso}T00:00:00`);
  d.setHours(h || 0, m || 0, 0, 0);
  return d;
}

/** Liegt jetzt zwischen von und bis? */
export function istOffen(plan, jetzt = new Date()) {
  if (!plan || plan.ausverkauft) return false;
  if (plan.tag !== isoTag(jetzt)) return false;
  const von = zeitAmTag(plan.tag, plan.von);
  const bis = zeitAmTag(plan.tag, plan.bis);
  return jetzt >= von && jetzt <= bis;
}

export function zufallId(laenge = 10) {
  const z = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const b = new Uint8Array(laenge);
  crypto.getRandomValues(b);
  return Array.from(b, (n) => z[n % z.length]).join('');
}

export function begrenzen(text, max) {
  const s = String(text ?? '').trim();
  return s.length > max ? s.slice(0, max) : s;
}

/* ---------- DOM ---------- */

/** Element bauen. h('div', {class: 'x'}, 'Text', kindElement) */
export function h(tag, attr, ...kinder) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attr || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'text') el.textContent = v;
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k === 'style') el.setAttribute('style', v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kind of kinder.flat(4)) {
    if (kind === null || kind === undefined || kind === false) continue;
    el.append(kind instanceof Node ? kind : document.createTextNode(String(kind)));
  }
  return el;
}

export const $ = (wahl, wurzel = document) => wurzel.querySelector(wahl);
export const $$ = (wahl, wurzel = document) => [...wurzel.querySelectorAll(wahl)];

export function leeren(el) {
  while (el && el.firstChild) el.removeChild(el.firstChild);
  return el;
}

/** Nur Zeichnungen, keine Dekoration. 20x20, strichbasiert. */
const ZEICHEN = {
  zurueck: 'M15 19l-7-7 7-7',
  weiter: 'M9 5l7 7-7 7',
  runter: 'M7 10l5 5 5-5',
  schliessen: 'M6 6l12 12M18 6L6 18',
  suchen: 'M11 19a8 8 0 100-16 8 8 0 000 16zM21 21l-4.3-4.3',
  standort: 'M12 2v3M12 19v3M2 12h3M19 12h3M12 16a4 4 0 100-8 4 4 0 000 8z',
  karte: 'M12 21s7-6.2 7-11a7 7 0 10-14 0c0 4.8 7 11 7 11zM12 12.5a2.5 2.5 0 100-5 2.5 2.5 0 000 5z',
  liste: 'M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01',
  beutel: 'M6 8h12l-1 12H7L6 8zM9 8V6a3 3 0 016 0v2',
  person: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21a8 8 0 0116 0',
  sonne: 'M12 4V2M12 22v-2M4 12H2M22 12h-2M5.6 5.6L4.2 4.2M19.8 19.8l-1.4-1.4M18.4 5.6l1.4-1.4M4.2 19.8l1.4-1.4M12 17a5 5 0 100-10 5 5 0 000 10z',
  mond: 'M20 14.5A8.5 8.5 0 019.5 4a8.5 8.5 0 1010.5 10.5z',
  uhr: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 7.5V12l3 2',
  haken: 'M4 12.5l5 5L20 6.5',
  plus: 'M12 5v14M5 12h14',
  stern: 'M12 3.5l2.6 5.5 6 .8-4.4 4.2 1.1 6-5.3-2.9-5.3 2.9 1.1-6L3.4 9.8l6-.8L12 3.5z',
  fahne: 'M5 21V4h9l-1 3h6l-1.5 5 1.5 5H5',
  bild: 'M4 5h16v14H4zM4 15l4.5-4.5 4 4L16 11l4 4M9 9.5a1 1 0 100-2 1 1 0 000 2z',
  zahnrad: 'M12 15a3 3 0 100-6 3 3 0 000 6zM19.4 15a1.7 1.7 0 00.3 1.9l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-2.9 1.2V21a2 2 0 11-4 0v-.1A1.7 1.7 0 007.5 19l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00-1.2-2.9H3a2 2 0 110-4h.1A1.7 1.7 0 004.6 7.5l-.1-.1a2 2 0 112.8-2.8l.1.1A1.7 1.7 0 009 4.6V3a2 2 0 114 0v.1a1.7 1.7 0 002.9 1.2l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 001.2 2.9H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z',
  truck: 'M3 16V7h11v9M14 10h4l3 3.5V16M3 16h2.2M9 16h2.8M16.5 16h1.3M6.6 18.4a1.8 1.8 0 100-3.6 1.8 1.8 0 000 3.6zM18.2 18.4a1.8 1.8 0 100-3.6 1.8 1.8 0 000 3.6z',
  telefon: 'M5 3h3.5l1.8 4.4-2.2 1.6a12 12 0 006 6l1.6-2.2L20 14.5V18a2 2 0 01-2.2 2A16.5 16.5 0 013 6.2 2 2 0 015 3z'
};

export function zeichen(name, groesse) {
  const d = ZEICHEN[name];
  if (!d) return null;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.7');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  if (groesse) { svg.setAttribute('width', groesse); svg.setAttribute('height', groesse); }
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.setAttribute('d', d);
  svg.append(p);
  return svg;
}

/* ---------- Zustand ---------- */

/** Kleiner Zustand mit Abo. */
export function erstelleZustand(start) {
  let wert = { ...start };
  const hoerer = new Set();
  return {
    get: () => wert,
    setze(teil) {
      const alt = wert;
      wert = { ...wert, ...teil };
      for (const f of hoerer) f(wert, alt);
    },
    abo(f) {
      hoerer.add(f);
      return () => hoerer.delete(f);
    }
  };
}

/** Ereignisse im Programm. */
export function erstelleBus() {
  const m = new Map();
  return {
    an(name, f) {
      if (!m.has(name)) m.set(name, new Set());
      m.get(name).add(f);
      return () => m.get(name).delete(f);
    },
    ruf(name, daten) {
      for (const f of m.get(name) || []) {
        try { f(daten); } catch (e) { console.error(`Fehler im Hörer ${name}`, e); }
      }
    }
  };
}

/* ---------- Ablage im Browser ---------- */

export const ablage = {
  lies(schluesselName, standard = null) {
    try {
      const r = localStorage.getItem(`truckify.${schluesselName}`);
      return r === null ? standard : JSON.parse(r);
    } catch { return standard; }
  },
  schreib(schluesselName, wert) {
    try { localStorage.setItem(`truckify.${schluesselName}`, JSON.stringify(wert)); return true; }
    catch { return false; }
  },
  weg(schluesselName) {
    try { localStorage.removeItem(`truckify.${schluesselName}`); } catch { /* egal */ }
  }
};

/* ---------- Router ---------- */

export function erstelleRouter(aufWechsel) {
  function lesen() {
    const roh = location.hash.replace(/^#\/?/, '');
    const [pfad, abfrage] = roh.split('?');
    const teile = pfad.split('/').filter(Boolean);
    return { teile, name: teile[0] || 'start', arg: teile[1] || null, abfrage: new URLSearchParams(abfrage || '') };
  }
  const los = () => aufWechsel(lesen());
  addEventListener('hashchange', los);
  const adresse = (ziel) => `#/${String(ziel).replace(/^#?\/?/, '')}`;
  // Wie viele eigene Schritte liegen hinter uns. Daran erkennt die
  // Zurueck-Taste, ob es ueberhaupt etwas gibt, wohin sie springen kann.
  const tiefe = () => (history.state && history.state.tiefe) || 0;
  return {
    jetzt: lesen,
    start: los,
    /** Einen Schritt weiter. Legt einen Eintrag im Verlauf an. */
    geh(ziel) {
      const neu = adresse(ziel);
      if (location.hash === neu) { los(); return; }
      history.pushState({ tiefe: tiefe() + 1 }, '', neu);
      los();
    },
    /** Gleicher Schritt, andere Adresse. Fuer Reiter innerhalb einer Ansicht. */
    ersetze(ziel) {
      const neu = adresse(ziel);
      history.replaceState({ tiefe: tiefe() }, '', neu);
      los();
    },
    zurueck() {
      if (tiefe() > 0) history.back();
      else this.geh('');
    }
  };
}

/* ---------- Meldungen ---------- */

export function meldung(text, art = 'normal') {
  const halter = $('#meldungen');
  if (!halter) return;
  const el = h('div', { class: `meldung${art === 'fehler' ? ' meldung-fehler' : ''}`, role: 'status', text });
  // Immer nur eine Meldung. Zwei uebereinander verdecken den Inhalt.
  halter.replaceChildren(el);
  setTimeout(() => {
    el.style.transition = 'opacity .2s ease';
    el.style.opacity = '0';
    setTimeout(() => el.remove(), 220);
  }, art === 'fehler' ? 4200 : 2600);
}

/* ---------- Fenster ---------- */

/** Fenster mit eigenem Inhalt. Gibt eine Funktion zum Schliessen. */
export function fenster({ titel, rumpf, fuss, aufZu }) {
  const alt = $('#fenster-halter');
  if (alt) alt.remove();

  const zu = () => {
    halter.remove();
    document.body.style.overflow = '';
    removeEventListener('keydown', taste);
    removeEventListener('hashchange', zu);
    if (aufZu) aufZu();
  };
  const taste = (e) => { if (e.key === 'Escape') zu(); };

  const kasten = h('div', { class: 'fenster', role: 'dialog', 'aria-modal': 'true', 'aria-label': titel },
    h('div', { class: 'fenster-kopf' },
      h('div', { class: 't3', text: titel }),
      h('button', { class: 'knopf-rund', type: 'button', 'aria-label': 'Schliessen', onclick: zu }, zeichen('schliessen'))
    ),
    h('div', { class: 'fenster-rumpf' }, rumpf),
    fuss ? h('div', { class: 'fenster-fuss' }, fuss) : null
  );
  const halter = h('div', { id: 'fenster-halter', onclick: (e) => { if (e.target === halter) zu(); } }, kasten);
  document.body.append(halter);
  document.body.style.overflow = 'hidden';
  addEventListener('keydown', taste);
  // Wechselt die Ansicht, etwa mit der Zuruecktaste des Handys, geht das
  // Fenster zu. Sonst bliebe eine graue Flaeche ueber der neuen Ansicht.
  addEventListener('hashchange', zu);
  const erstes = kasten.querySelector('input, select, textarea, button.knopf-haupt');
  // Nur, wenn noch niemand ein Feld im Fenster gewaehlt hat. Sonst
  // springt der Cursor zurueck ins erste Feld, waehrend man schon im
  // zweiten tippt, und der Preis landet im Namen.
  if (erstes) setTimeout(() => { if (!kasten.contains(document.activeElement)) erstes.focus(); }, 40);
  return zu;
}

/** Ja-Nein-Frage. */
export function frage({ titel, text, jaText = 'Ja', neinText = 'Abbrechen', gefaehrlich = false }) {
  return new Promise((loese) => {
    let zu;
    const nein = h('button', { class: 'knopf knopf-rand', type: 'button', text: neinText, onclick: () => { loese(false); zu(); } });
    const ja = h('button', {
      class: `knopf ${gefaehrlich ? 'knopf-rot' : 'knopf-haupt'}`, type: 'button', text: jaText,
      onclick: () => { loese(true); zu(); }
    });
    zu = fenster({
      titel,
      rumpf: h('p', { class: 'gedimmt', text }),
      fuss: [nein, ja],
      aufZu: () => loese(false)
    });
  });
}

/* ---------- Teilen ---------- */

/** Volle Adresse zu einer Route der App, zum Weitergeben. */
export function appUrl(hash) {
  const basis = `${location.origin}${location.pathname.replace(/index\.html$/, '')}`;
  return `${basis}#/${hash}`;
}

/**
 * Teilt eine Adresse. Wo das Gerät nichts zum Teilen hat, landet sie in der
 * Zwischenablage. Ein Abbruch durch den Nutzer ist kein Fehler.
 */
export async function teilen({ titel, text, url }) {
  try {
    if (navigator.share) { await navigator.share({ title: titel, text, url }); return 'geteilt'; }
  } catch (e) {
    if (e && e.name === 'AbortError') return 'abgebrochen';
  }
  try {
    await navigator.clipboard.writeText(url);
    meldung('Link kopiert');
    return 'kopiert';
  } catch {
    meldung('Teilen hat nicht geklappt', 'fehler');
    return 'fehler';
  }
}

/* ---------- Gemeinsame Bausteine ---------- */

/** Kopfzeile einer Ansicht: Zurück, Titel, Werkzeuge. */
export function seitenKopf({ titel, zurueck, werkzeuge, alsTitel }) {
  return h('div', { class: 'seiten-kopf' },
    zurueck
      ? h('button', { class: 'knopf-rund', type: 'button', 'aria-label': 'Zurück', onclick: zurueck }, zeichen('zurueck'))
      : null,
    // Traegt die Kopfzeile den einzigen Titel der Ansicht, ist sie auch die
    // Überschrift. Sonst steht die Überschrift im Inhalt.
    h(alsTitel ? 'h1' : 'div', { class: 'titel kappen', text: titel || '' }),
    werkzeuge || null
  );
}

/** Leerer Zustand mit Titel, Erklärung und optionaler Aktion. */
export function leerZustand(titel, text, aktion) {
  return h('div', { class: 'leer' },
    h('div', { class: 't3', text: titel }),
    text ? h('p', { text }) : null,
    aktion || null
  );
}

/** Reihe in einer Feldkarte. */
export function reihe({ titel, text, links, rechts, pfeil, aufKlick, marke }) {
  const inhalt = h('div', { class: 'reihe-inhalt' },
    h('div', { class: 'reihe-titel kappen-2', style: 'font-weight:560' }, titel, marke ? ' ' : null, marke || null),
    text ? h('div', { class: 'klein gedimmt kappen-2', text }) : null
  );
  const kinder = [links || null, inhalt, rechts || null, pfeil ? h('span', { class: 'reihe-pfeil' }, zeichen('weiter')) : null];
  return aufKlick
    ? h('button', { class: 'reihe', type: 'button', onclick: aufKlick }, kinder)
    : h('div', { class: 'reihe reihe-still' }, kinder);
}
