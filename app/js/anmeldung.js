// Anmeldung.
//
// Kunden melden sich mit ihrem Google-Konto an, denn bestellen geht nur
// mit Konto. Trucks und der Betreiber koennen zusaetzlich einen Link per
// E-Mail bekommen. Ohne Datenbank wird beides nur nachgestellt.

import { h, reihe, meldung, fenster, zeichen, zuRappen } from './core.js';
import { daten, mitDatenbank } from './data.js';
import { schutzPruefen } from './schutz.js';

/**
 * Knopf, der die Anmeldung mit dem Google-Konto startet. Mit Datenbank
 * verlaesst der Browser dabei die Seite und kommt angemeldet zurueck.
 * Ohne Datenbank wird die Anmeldung nur nachgestellt.
 */
export function googleKnopf(ctx, { text = 'Mit Google anmelden', danach } = {}) {
  const knopf = h('button', { class: 'knopf knopf-haupt knopf-breit', type: 'button', text });
  knopf.addEventListener('click', async () => {
    knopf.disabled = true;
    const vorher = knopf.textContent;
    knopf.textContent = 'Einen Moment';
    try {
      const r = await daten.anmeldenGoogle();
      if (r?.weitergeleitet) return;
      meldung('Angemeldet');
      if (danach) danach(); else ctx.neuZeichnen();
    } catch (e) {
      meldung(e.message || 'Anmeldung hat nicht geklappt', 'fehler');
      knopf.disabled = false;
      knopf.textContent = vorher;
    }
  });
  return knopf;
}

/**
 * Block, der erklaert, warum ein Konto noetig ist, und den Weg dahin zeigt.
 */
export function anmeldeBlock(ctx, { titel, text, danach } = {}) {
  return h('div', { class: 'block', style: 'gap:10px;max-width:420px' },
    titel ? h('h2', { class: 't3', text: titel }) : null,
    text ? h('p', { class: 'gedimmt', text }) : null,
    googleKnopf(ctx, { danach }),
    h('p', { class: 'klein gedimmt-2', text: mitDatenbank
      ? 'Truckify sieht nur Name und E-Mail-Adresse des Kontos.'
      : 'Ohne Datenbank wird die Anmeldung nur nachgestellt.' })
  );
}

/**
 * Karte mit E-Mail-Feld. Schickt einen Anmeldelink und sagt danach,
 * dass die Person in ihr Postfach schauen soll.
 */
export function emailAnmeldung(ctx, { hinweis }) {
  const feld = h('input', {
    class: 'feld', type: 'email', autocomplete: 'email', inputmode: 'email',
    placeholder: 'name@beispiel.ch', maxlength: '160'
  });
  const fehlerEl = h('p', { class: 'feld-fehler' });
  const knopf = h('button', { class: 'knopf knopf-haupt knopf-breit', type: 'button', text: 'Link senden' });

  const senden = async () => {
    fehlerEl.textContent = '';
    const email = feld.value.trim();
    if (!email.includes('@') || email.length < 5) {
      fehlerEl.textContent = 'E-Mail-Adresse eingeben';
      feld.focus();
      return;
    }
    knopf.disabled = true;
    knopf.textContent = 'Wird gesendet';
    try {
      await daten.anmelden(email);
      knopf.replaceWith(h('p', { class: 'gedimmt' },
        'Der Link ist unterwegs an ', h('strong', { text: email }),
        '. Im Postfach nachsehen und darauf tippen.'));
    } catch (e) {
      fehlerEl.textContent = e.message || 'Senden hat nicht geklappt';
      knopf.disabled = false;
      knopf.textContent = 'Link senden';
    }
  };

  knopf.addEventListener('click', senden);
  feld.addEventListener('keydown', (e) => { if (e.key === 'Enter') senden(); });

  // Ein Eingabefeld ueber die ganze Breite einer Desktop-Seite liest
  // sich schlecht, deshalb begrenzt.
  return h('div', { class: 'block', style: 'gap:10px;max-width:420px' },
    hinweis ? h('p', { class: 'gedimmt', text: hinweis }) : null,
    h('div', { class: 'feld-gruppe' }, h('label', { text: 'E-Mail-Adresse' }), feld),
    fehlerEl,
    knopf
  );
}

/**
 * Fenster, in dem ein Wägeli sich selbst eintraegt. Pflicht sind Name des
 * Wägeli, Name, Telefon und E-Mail des Inhabers und mindestens ein Gericht
 * mit Preis. Ohne Menue gaebe es fuer Kunden nichts zu sehen. Die
 * Datenbank prueft dasselbe noch einmal (public.truck_anlegen).
 */
export function truckAnlegenFenster(ctx, fertig) {
  const feld = (attr) => h('input', { class: 'feld', type: 'text', ...attr });
  const gruppe = (label, el, hinweis) => h('div', { class: 'feld-gruppe' },
    h('label', { text: label }), el,
    hinweis ? h('p', { class: 'klein gedimmt-2', text: hinweis }) : null);

  const name = feld({ maxlength: '60', placeholder: 'Zum Beispiel Rollende Pizzeria', autocomplete: 'organization' });
  const kueche = feld({ maxlength: '40', placeholder: 'Zum Beispiel Pizza' });
  const beschreibung = h('textarea', { class: 'feld', maxlength: '500', placeholder: 'Was gibt es bei euch?' });
  const konto = daten.konto();
  const inhaber = feld({ maxlength: '80', placeholder: 'Vorname und Nachname', autocomplete: 'name', value: konto?.name && konto.name !== 'Gast' ? konto.name : '' });
  const telefon = feld({ type: 'tel', maxlength: '30', placeholder: '079 123 45 67', autocomplete: 'tel' });
  const email = feld({ type: 'email', maxlength: '160', placeholder: 'name@beispiel.ch', autocomplete: 'email', inputmode: 'email', value: konto?.email || '' });

  // Menuekarte: eine Zeile je Gericht, Name und Preis.
  const zeilen = [];
  const liste = h('div', { class: 'menu-eingabe' });
  const zeileNeu = () => {
    const gName = feld({ maxlength: '80', placeholder: 'Gericht', 'aria-label': 'Name des Gerichts' });
    const gPreis = feld({ inputmode: 'decimal', maxlength: '7', placeholder: '0.00', 'aria-label': 'Preis in Franken', class: 'feld zahl' });
    const weg = h('button', { class: 'knopf-rund', type: 'button', 'aria-label': 'Gericht entfernen' }, zeichen('schliessen'));
    const zeile = { gName, gPreis, el: h('div', { class: 'menu-eingabe-zeile' }, gName, h('div', { class: 'menu-eingabe-preis' }, h('span', { class: 'gedimmt', text: 'CHF' }), gPreis), weg) };
    weg.addEventListener('click', () => {
      if (zeilen.length === 1) { gName.value = ''; gPreis.value = ''; gName.focus(); return; }
      zeilen.splice(zeilen.indexOf(zeile), 1);
      zeile.el.remove();
    });
    zeilen.push(zeile);
    liste.append(zeile.el);
    return zeile;
  };
  zeileNeu(); zeileNeu(); zeileNeu();
  const mehr = h('button', { class: 'knopf knopf-rand', type: 'button', text: 'Weiteres Gericht' });
  mehr.addEventListener('click', () => { if (zeilen.length < 40) zeileNeu().gName.focus(); });

  const fehlerEl = h('p', { class: 'feld-fehler', role: 'alert' });
  let zu;

  const zeigeFehler = (text, el) => {
    fehlerEl.textContent = text;
    for (const f of document.querySelectorAll('#fenster-halter [aria-invalid]')) f.removeAttribute('aria-invalid');
    if (el) {
      el.setAttribute('aria-invalid', 'true');
      el.focus();
      el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  };

  const speichern = h('button', { class: 'knopf knopf-haupt knopf-breit', type: 'button', text: 'Wägeli eintragen' });
  speichern.addEventListener('click', async () => {
    if (name.value.trim().length < 2) return zeigeFehler('Name des Wägeli fehlt.', name);
    if (inhaber.value.trim().length < 2) return zeigeFehler('Dein Name fehlt.', inhaber);
    if (telefon.value.replace(/\D/g, '').length < 9) return zeigeFehler('Telefonnummer fehlt, zum Beispiel 079 123 45 67.', telefon);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.value.trim())) return zeigeFehler('E-Mail-Adresse stimmt nicht.', email);

    const gerichte = [];
    for (const z of zeilen) {
      const n = z.gName.value.trim();
      const p = z.gPreis.value.trim();
      if (!n && !p) continue;
      if (n.length < 2) return zeigeFehler('Bei diesem Preis fehlt der Name des Gerichts.', z.gName);
      const rappen = zuRappen(p);
      if (rappen === null) return zeigeFehler(`Preis für «${n}» fehlt, zum Beispiel 12.50.`, z.gPreis);
      if (rappen < 50 || rappen > 20000) return zeigeFehler(`Preis für «${n}» muss zwischen CHF 0.50 und CHF 200.00 liegen.`, z.gPreis);
      gerichte.push({ name: n, preis: rappen });
    }
    if (!gerichte.length) return zeigeFehler('Mindestens ein Gericht mit Preis eintragen.', zeilen[0].gName);

    zeigeFehler('');
    speichern.disabled = true;
    speichern.textContent = 'Wird eingetragen';
    try {
      await schutzPruefen();
      const truck = await daten.truckAnlegen({
        name: name.value, kueche: kueche.value, beschreibung: beschreibung.value,
        telefon: telefon.value, inhaberName: inhaber.value, email: email.value, gerichte
      });
      meldung('Wägeli eingetragen');
      zu();
      if (fertig) fertig(truck);
      else {
        // Als Naechstes fehlt nur der Standort: wo und wie lange.
        sessionStorage.setItem('standort-sofort', '1');
        ctx.router.geh('portal/standort');
      }
    } catch (e) {
      zeigeFehler(e.message || 'Hat nicht geklappt');
      speichern.disabled = false;
      speichern.textContent = 'Wägeli eintragen';
    }
  });

  zu = fenster({
    titel: 'Wägeli eintragen',
    rumpf: h('div', { class: 'block', style: 'gap:24px' },
      h('div', { class: 'block', style: 'gap:12px' },
        h('h3', { class: 't4', text: 'Dein Wägeli' }),
        gruppe('Name', name),
        gruppe('Küche (freiwillig)', kueche),
        gruppe('Beschreibung (freiwillig)', beschreibung)
      ),
      h('div', { class: 'block', style: 'gap:12px' },
        h('h3', { class: 't4', text: 'Kontakt' }),
        gruppe('Dein Name', inhaber),
        gruppe('Telefon', telefon, 'Steht auf deiner Seite, damit Kunden anrufen können.'),
        gruppe('E-Mail', email, 'Sieht nur der Betreiber von Truckify. Für Rückfragen zum Eintrag.')
      ),
      h('div', { class: 'block', style: 'gap:12px' },
        h('h3', { class: 't4', text: 'Menükarte' }),
        h('p', { class: 'klein gedimmt', text: 'Mindestens ein Gericht mit Preis. Fotos und weitere Gerichte gehen später im Portal.' }),
        liste,
        mehr
      ),
      h('p', { class: 'klein gedimmt', text: mitDatenbank
        ? 'Der Betreiber prüft den Eintrag, danach ist das Wägeli öffentlich sichtbar.'
        : 'Ohne Datenbank ist das Wägeli sofort sichtbar. In der echten App prüft der Betreiber zuerst.' })
    ),
    fuss: h('div', { class: 'block', style: 'gap:8px;width:100%' }, fehlerEl, speichern)
  });
  // Sobald man das markierte Feld korrigiert, verschwindet der Hinweis.
  document.querySelector('#fenster-halter')?.addEventListener('input', (e) => {
    if (e.target.getAttribute?.('aria-invalid')) zeigeFehler('');
  });
}

/**
 * Was ein angemeldeter Mensch ohne eigenen Truck sieht: den Weg, einen
 * einzutragen.
 */
export function truckFehltKarte(ctx) {
  const knopf = h('button', {
    class: 'knopf knopf-haupt knopf-breit', type: 'button',
    onclick: () => truckAnlegenFenster(ctx)
  }, 'Wägeli eintragen');

  return h('div', { class: 'block', style: 'gap:10px;max-width:420px' },
    h('p', { class: 'gedimmt', text: 'Zu diesem Konto gehört noch kein Wägeli. Name, Kontakt und Menükarte eintragen, das dauert zwei Minuten.' }),
    knopf
  );
}

export { mitDatenbank };
