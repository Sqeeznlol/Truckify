// Anmeldung.
//
// Kunden melden sich mit ihrem Google-Konto an, denn bestellen geht nur
// mit Konto. Trucks und der Betreiber koennen zusaetzlich einen Link per
// E-Mail bekommen. Ohne Datenbank wird beides nur nachgestellt.

import { h, reihe, meldung, fenster } from './core.js';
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

/** Fenster, in dem ein Truck sich selbst eintraegt. */
export function truckAnlegenFenster(ctx, fertig) {
  const name = h('input', { class: 'feld', type: 'text', maxlength: '60', placeholder: 'Zum Beispiel Rollende Pizzeria' });
  const kueche = h('input', { class: 'feld', type: 'text', maxlength: '40', placeholder: 'Zum Beispiel Pizza' });
  const telefon = h('input', { class: 'feld', type: 'tel', maxlength: '30', placeholder: '079 123 45 67' });
  const beschreibung = h('textarea', { class: 'feld', maxlength: '500', placeholder: 'Was gibt es bei euch? (freiwillig)' });
  const fehlerEl = h('p', { class: 'feld-fehler' });
  let zu;

  const speichern = h('button', { class: 'knopf knopf-haupt', type: 'button', text: 'Truck eintragen' });
  speichern.addEventListener('click', async () => {
    fehlerEl.textContent = '';
    if (name.value.trim().length < 2) { fehlerEl.textContent = 'Name fehlt'; name.focus(); return; }
    speichern.disabled = true;
    try {
      await schutzPruefen();
      const truck = await daten.truckAnlegen({
        name: name.value, kueche: kueche.value,
        beschreibung: beschreibung.value, telefon: telefon.value
      });
      meldung('Truck eingetragen');
      zu();
      if (fertig) fertig(truck); else ctx.neuZeichnen();
    } catch (e) {
      fehlerEl.textContent = e.message || 'Hat nicht geklappt';
      speichern.disabled = false;
    }
  });

  zu = fenster({
    titel: 'Truck eintragen',
    rumpf: h('div', { class: 'block', style: 'gap:12px' },
      h('div', { class: 'feld-gruppe' }, h('label', { text: 'Name' }), name),
      h('div', { class: 'feld-gruppe' }, h('label', { text: 'Küche' }), kueche),
      h('div', { class: 'feld-gruppe' }, h('label', { text: 'Telefon' }), telefon),
      h('div', { class: 'feld-gruppe' }, h('label', { text: 'Beschreibung' }), beschreibung),
      fehlerEl,
      h('p', { class: 'klein gedimmt', text: mitDatenbank
        ? 'Der Betreiber prüft den Eintrag, danach ist der Truck öffentlich sichtbar.'
        : 'Ohne Datenbank ist der Truck sofort sichtbar. In der echten App prüft der Betreiber zuerst.' })
    ),
    fuss: speichern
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
  }, 'Truck eintragen');

  return h('div', { class: 'block', style: 'gap:10px;max-width:420px' },
    h('p', { class: 'gedimmt', text: 'Zu diesem Zugang gehört noch kein Truck.' }),
    knopf
  );
}

export { mitDatenbank };
