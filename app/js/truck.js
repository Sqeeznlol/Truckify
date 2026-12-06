// Truck-Portal: Bestellungen, Tagesmenü, Standort, Profil.

import {
  h, chf, frankenText, zuRappen, uhr, datum, isoTag, tagName, wochentag, relativ, zeichen,
  leerZustand, reihe, meldung, fenster, frage, begrenzen, teilen, appUrl
} from './core.js';
import { daten, mitDatenbank, STATUS_TEXT, OFFENE_STATUS, SPOT_ARTEN } from './data.js';
import { emailAnmeldung, truckFehltKarte, googleKnopf, truckAnlegenFenster } from './anmeldung.js';
import { miniKarte, wahlKarte } from './map.js';
import { bildAufbereiten, vorschauWeg } from './foto.js';
import { pushSchalter } from './push.js';
import { qrSvg } from './qr.js';
import { neueBestellungPruefen, tonAn, tonSetzen, signalGeben, signalZuruecksetzen } from './signal.js';

const TABS = [
  ['bestellungen', 'Bestellungen'],
  ['menu', 'Tagesmenü'],
  ['standort', 'Standort'],
  ['profil', 'Profil']
];

export async function ansichtPortal(ctx, tab = 'bestellungen') {
  if (daten.rolle() !== 'truck') return anmeldeAnsicht(ctx);
  const truckId = daten.meinTruckId();
  let truck;
  try { truck = await daten.truck(truckId); }
  catch { signalZuruecksetzen(); await daten.abmelden(); return anmeldeAnsicht(ctx); }

  const aktiv = TABS.some(([k]) => k === tab) ? tab : 'bestellungen';
  const rumpf = h('div', { class: 'block', style: 'margin-top:20px' });

  const leiste = h('div', { class: 'tabs', role: 'tablist' },
    ...TABS.map(([k, t]) => h('button', {
      type: 'button', role: 'tab', 'aria-selected': k === aktiv ? 'true' : 'false', text: t,
      onclick: () => ctx.router.ersetze(`portal/${k}`)
    }))
  );

  const wurzel = h('div', { class: 'block' },
    h('div', { class: 'block', style: 'gap:4px' },
      h('h1', { class: 't1', text: truck.name }),
      h('p', { class: 'klein gedimmt' },
        truck.geprueft ? 'Geprüft' : 'Noch nicht geprüft',
        truck.ausgeblendet ? ' · ausgeblendet' : null
      )
    ),
    await ersteSchritte(ctx, truck, aktiv),
    leiste,
    rumpf
  );

  if (aktiv === 'bestellungen') await tabBestellungen(ctx, truck, rumpf);
  else if (aktiv === 'menu') await tabMenu(ctx, truck, rumpf);
  else if (aktiv === 'standort') await tabStandort(ctx, truck, rumpf);
  else await tabProfil(ctx, truck, rumpf);

  return { art: 'breit', titel: 'Truck-Portal', zurueck: true, el: wurzel, lebend: true };
}

/**
 * Was einem neuen Truck noch fehlt, bis Kunden bei ihm bestellen koennen.
 * Steht nur so lange, wie etwas fehlt, und verschwindet danach von selbst.
 * Ohne das landet ein frisch eingetragener Truck in einem leeren Portal
 * und weiss nicht, was zu tun ist.
 */
async function ersteSchritte(ctx, truck, aktiv) {
  const tag = isoTag();
  const [posten, heute, plaene] = await Promise.all([
    daten.menu(truck.id),
    daten.tagesmenuIds(truck.id, tag),
    daten.planFuerTruck(truck.id)
  ]);
  const schritte = [
    {
      fertig: posten.length > 0,
      titel: 'Gerichte anlegen',
      text: 'Name und Preis, einmal erfassen.',
      ziel: 'portal/menu'
    },
    {
      fertig: heute.length > 0,
      titel: 'Tagesmenü für heute wählen',
      text: 'Ankreuzen, was heute im Angebot ist.',
      ziel: 'portal/menu'
    },
    {
      fertig: plaene.some((p) => p.tag >= tag),
      titel: 'Standort eintragen',
      text: 'Wo ihr steht, von wann bis wann.',
      ziel: 'portal/standort'
    },
    {
      fertig: Boolean(truck.telefon),
      titel: 'Telefon hinterlegen',
      text: 'Damit Kunden bei Rückfragen anrufen können.',
      ziel: 'portal/profil'
    }
  ];
  const offen = schritte.filter((s) => !s.fertig);
  if (!offen.length) {
    // Bestellen geht schon. Was noch fehlt, ist das, was in der Liste zuerst
    // auffaellt: ein Bild. Ohne Foto sieht der Kunde dort nur Text.
    if (aktiv === 'profil' || truck.foto || posten.some((p) => p.foto)) return null;
    const hinweis = h('div', { class: 'feldkarte' });
    hinweis.append(reihe({
      titel: 'Foto vom Truck hochladen',
      text: 'Mit Bild fällt euer Truck in der Liste auf. Ein Foto vom Truck oder vom besten Gericht reicht.',
      pfeil: true,
      aufKlick: () => ctx.router.ersetze('portal/profil')
    }));
    return h('div', { class: 'block', style: 'gap:8px;margin-top:16px' },
      h('h2', { class: 't3', text: 'Noch ein Tipp' }),
      hinweis
    );
  }

  const fertig = schritte.length - offen.length;
  const karte = h('div', { class: 'feldkarte' });
  for (const s of schritte) {
    karte.append(reihe({
      titel: s.fertig ? `${s.titel} · erledigt` : s.titel,
      text: s.fertig ? null : s.text,
      pfeil: !s.fertig,
      aufKlick: s.fertig ? null : () => ctx.router.ersetze(s.ziel)
    }));
  }

  return h('div', { class: 'block', style: 'gap:8px;margin-top:16px' },
    h('h2', { class: 't3', text: 'Erste Schritte' }),
    h('p', { class: 'klein gedimmt', text: `${fertig} von ${schritte.length} erledigt. Erst danach können Kunden bestellen.` }),
    karte
  );
}

/* ---------- Anmeldung ---------- */

async function anmeldeAnsicht(ctx) {
  const wurzel = h('div', { class: 'block' },
    h('h1', { class: 't1', text: 'Truck-Portal' }),
    h('p', { class: 'gedimmt', text: 'Hier verwaltet ein Truck sein Tagesmenü, seinen Standort und die Bestellungen.' })
  );

  if (mitDatenbank) {
    // Angemeldet, aber ohne eigenen Truck: dann eintragen.
    if (daten.angemeldet()) {
      wurzel.append(truckFehltKarte(ctx));
      return { art: 'breit', titel: 'Truck-Portal', zurueck: true, el: wurzel };
    }
    wurzel.append(
      h('div', { class: 'block', style: 'gap:10px;max-width:420px' },
        h('p', { class: 'gedimmt', text: 'Mit dem Google-Konto anmelden. Danach Wägeli, Kontakt und Menükarte eintragen.' }),
        googleKnopf(ctx)
      ),
      h('div', { class: 'trenner' }),
      emailAnmeldung(ctx, {
        hinweis: 'Oder einen Link per E-Mail bekommen, ohne Passwort.'
      })
    );
    return { art: 'breit', titel: 'Truck-Portal', zurueck: true, el: wurzel };
  }

  // Fassung ohne Datenbank. Wer hier landet, hat meistens selbst einen
  // Truck: der eigene Eintrag steht darum zuoberst, die Beispiele danach.
  const trucks = await daten.trucks({ alle: true });
  const eigener = h('button', {
    class: 'knopf knopf-haupt knopf-breit', type: 'button',
    onclick: async () => {
      if (!daten.angemeldet()) await daten.anmeldenGoogle();
      truckAnlegenFenster(ctx);
    }
  }, 'Eigenes Wägeli eintragen');

  wurzel.append(
    h('div', { class: 'block', style: 'gap:10px;max-width:460px' },
      h('p', { class: 'gedimmt', text: 'In zwei Minuten eingetragen: Name, Küche, Telefon. Danach Gerichte, Tagesmenü und Standort.' }),
      eigener,
      h('p', { class: 'klein gedimmt-2', text: 'Der Eintrag ist zurzeit kostenlos und wird geprüft, bevor er öffentlich sichtbar ist.' })
    )
  );

  if (!trucks.length) return { art: 'breit', titel: 'Truck-Portal', zurueck: true, el: wurzel };

  const karte = h('div', { class: 'feldkarte' });
  for (const t of trucks) {
    karte.append(reihe({
      titel: t.name,
      text: t.kueche,
      pfeil: true,
      aufKlick: async () => {
        await daten.anmelden('truck', t.id);
        meldung(`Angemeldet als ${t.name}`);
        ctx.router.geh('portal/bestellungen');
      }
    }));
  }
  wurzel.append(h('div', { class: 'block', style: 'gap:8px' },
    h('h2', { class: 't3', text: 'Oder einen Beispiel-Truck ansehen' }),
    h('p', { class: 'klein gedimmt', text: 'Zum Ausprobieren, ohne etwas einzutragen.' }),
    karte));
  return { art: 'breit', titel: 'Truck-Portal', zurueck: true, el: wurzel };
}

/* ---------- Bestellungen ---------- */

const NAECHSTER = {
  neu: [['angenommen', 'Annehmen', 'knopf-haupt'], ['abgelehnt', 'Ablehnen', 'knopf-rot']],
  angenommen: [['bereit', 'Bereit melden', 'knopf-haupt'], ['abgelehnt', 'Ablehnen', 'knopf-rot']],
  bereit: [['abgeholt', 'Abgeholt', 'knopf-haupt']]
};

async function tabBestellungen(ctx, truck, rumpf) {
  const heute = isoTag();
  const alle = await daten.truckBestellungen(truck.id, { tag: heute });
  // Ton und Vibration, sobald eine neue Bestellung dazukommt. Ohne das
  // merkt es am Truck niemand, solange es keine Push-Meldungen gibt.
  neueBestellungPruefen(alle);
  const offene = alle.filter((b) => OFFENE_STATUS.includes(b.status));
  const fertige = alle.filter((b) => !OFFENE_STATUS.includes(b.status));

  const umsatz = alle.filter((b) => b.status === 'abgeholt').reduce((s, b) => s + b.total, 0);
  rumpf.append(
    h('div', { class: 'gitter' },
      kennzahl('Offen', String(offene.length)),
      kennzahl('Heute abgeholt', String(alle.filter((b) => b.status === 'abgeholt').length)),
      kennzahl('Umsatz heute', chf(umsatz))
    )
  );

  rumpf.append(tonZeile());

  if (!alle.length) {
    rumpf.append(leerZustand('Noch keine Bestellung heute', 'Neue Bestellungen erscheinen hier sofort.'));
    return;
  }

  const bauen = (titel, liste) => {
    if (!liste.length) return;
    rumpf.append(h('h2', { class: 't3', style: 'margin-top:12px', text: titel }));
    for (const b of liste) rumpf.append(bestellKarte(ctx, b));
  };
  bauen(`Offen (${offene.length})`, offene);
  bauen('Erledigt', fertige);
}

/**
 * Schalter fuer den Ton. Beim Antippen erklingt er einmal: nur so weiss
 * man, ob das Geraet ihn ueberhaupt spielt, und der erste Ton braucht
 * ohnehin eine Beruehrung der Seite.
 */
function tonZeile() {
  const karte = h('div', { class: 'feldkarte' });
  const bauen = () => {
    const an = tonAn();
    karte.replaceChildren(reihe({
      titel: 'Ton bei neuer Bestellung',
      text: an ? 'Zum Ausschalten antippen' : 'Zum Einschalten antippen',
      marke: h('span', { class: an ? 'marke marke-offen' : 'marke', text: an ? 'An' : 'Aus' }),
      aufKlick: () => {
        const neuerWert = !tonAn();
        tonSetzen(neuerWert);
        if (neuerWert) signalGeben();
        bauen();
      }
    }));
  };
  bauen();
  return karte;
}

function kennzahl(titel, wert) {
  return h('div', { class: 'feldkarte', style: 'padding:14px' },
    h('div', { class: 'klein gedimmt', text: titel }),
    h('div', { class: 't2 zahl', text: wert })
  );
}

function bestellKarte(ctx, b) {
  const stueck = b.posten.reduce((s, p) => s + p.menge, 0);
  const knoepfe = h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;margin-top:12px' });
  for (const [status, text, klasse] of NAECHSTER[b.status] || []) {
    knoepfe.append(h('button', {
      class: `knopf ${klasse}`, type: 'button', text,
      onclick: async () => {
        if (status === 'abgelehnt' && !(await frage({
          titel: 'Bestellung ablehnen?',
          text: `${b.vorname} sieht die Ablehnung sofort.`, jaText: 'Ablehnen', gefaehrlich: true
        }))) return;
        try { await daten.statusSetzen(b.id, status); meldung(`${STATUS_TEXT[status]}`); ctx.neuZeichnen(); }
        catch (e) { meldung(e.message, 'fehler'); }
      }
    }));
  }

  return h('div', { class: 'feldkarte', style: 'padding:14px' },
    h('div', { style: 'display:flex;align-items:baseline;gap:10px;flex-wrap:wrap' },
      h('div', { class: 't2 zahl', text: `#${b.nummer}` }),
      h('div', { class: 't4', text: b.vorname }),
      h('div', { class: 'klein gedimmt zahl', text: `${uhr(b.abholzeit)} · ${relativ(b.abholzeit)}` }),
      h('div', { style: 'flex:1 1 auto' }),
      h('span', {
        class: `marke ${b.status === 'bereit' ? 'marke-offen' : ['abgelehnt', 'storniert'].includes(b.status) ? 'marke-rot' : 'marke-blau'}`,
        text: STATUS_TEXT[b.status]
      })
    ),
    h('ul', { style: 'margin-top:10px;display:flex;flex-direction:column;gap:2px' },
      ...b.posten.map((p) => h('li', { style: 'display:flex;gap:10px' },
        h('span', { class: 'zahl', style: 'min-width:28px;font-weight:600', text: `${p.menge}×` }),
        h('span', { style: 'flex:1 1 auto', text: p.name }),
        h('span', { class: 'zahl gedimmt', text: chf(p.preis * p.menge) })
      ))
    ),
    h('div', { class: 'trenner', style: 'margin:10px 0' }),
    h('div', { style: 'display:flex;gap:10px' },
      h('span', { class: 'klein gedimmt', style: 'flex:1 1 auto', text: `${stueck} Stück` }),
      h('span', { class: 't4 zahl', text: chf(b.total) })
    ),
    b.anmerkung ? h('p', { class: 'klein', style: 'margin-top:10px', text: `Anmerkung: ${b.anmerkung}` }) : null,
    knoepfe.children.length ? knoepfe : null
  );
}

/* ---------- Tagesmenü ---------- */

async function tabMenu(ctx, truck, rumpf) {
  const heute = isoTag();
  const morgen = isoTag(new Date(Date.now() + 86400000));
  const [posten] = await Promise.all([daten.menu(truck.id)]);

  for (const tag of [heute, morgen]) {
    const gewaehlt = new Set(await daten.tagesmenuIds(truck.id, tag));
    const karte = h('div', { class: 'feldkarte' });
    if (!posten.length) {
      karte.append(h('div', { class: 'reihe reihe-still' },
        h('div', { class: 'reihe-inhalt klein gedimmt', text: 'Noch keine Gerichte angelegt' })));
    }
    for (const p of posten) {
      const an = gewaehlt.has(p.id);
      karte.append(reihe({
        titel: p.name,
        text: `${chf(p.preis)}${p.verfuegbar ? '' : ' · nicht verfügbar'}`,
        rechts: an ? h('span', { class: 'reihe-haken' }, zeichen('haken')) : null,
        aufKlick: async () => {
          const neu = an ? [...gewaehlt].filter((x) => x !== p.id) : [...gewaehlt, p.id];
          try { await daten.tagesmenuSetzen(truck.id, tag, neu); ctx.neuZeichnen(); }
          catch (e) { meldung(e.message, 'fehler'); }
        }
      }));
    }
    rumpf.append(
      h('div', { class: 'block', style: 'gap:8px' },
        h('h2', { class: 't3', text: `Angebot ${tagName(tag)}` }),
        h('p', { class: 'klein gedimmt', text: `${gewaehlt.size} von ${posten.length} Gerichten im Angebot` }),
        karte
      )
    );
  }

  const liste = h('div', { class: 'feldkarte' });
  for (const p of posten) {
    liste.append(reihe({
      titel: p.name,
      text: [p.beschreibung, chf(p.preis), p.verfuegbar ? null : 'nicht verfügbar'].filter(Boolean).join(' · '),
      links: h('div', { class: 'truck-foto', style: 'width:48px;height:48px' },
        p.foto ? h('img', { src: p.foto, alt: '' }) : h('div', { class: 'foto-leer' })),
      pfeil: true,
      aufKlick: () => gerichtFenster(ctx, truck.id, p)
    }));
  }
  if (!posten.length) {
    liste.append(h('div', { class: 'reihe reihe-still' },
      h('div', { class: 'reihe-inhalt klein gedimmt', text: 'Noch keine Gerichte' })));
  }
  rumpf.append(
    h('div', { class: 'block', style: 'gap:8px', 'data-rolle': 'gerichte' },
      h('h2', { class: 't3', text: 'Alle Gerichte' }),
      liste,
      h('button', {
        class: 'knopf knopf-rand knopf-breit', type: 'button',
        onclick: () => gerichtFenster(ctx, truck.id, null)
      }, zeichen('plus'), 'Gericht hinzufügen')
    )
  );
}

/**
 * Auswahl einer Uhrzeit in Viertelstunden. Ein <input type="time"> zeigt
 * je nach Sprache des Browsers "02:00 PM" statt 14:00, und daran laesst
 * sich von der Seite aus nichts aendern. Eine Liste zeigt ueberall
 * dasselbe und ist auf dem Handy schneller zu treffen.
 */
function zeitFeld(wert) {
  const zeiten = [];
  for (let m = 0; m < 24 * 60; m += 15) {
    zeiten.push(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
  }
  // Eine bestehende Zeit ausserhalb des Rasters geht nicht verloren.
  if (wert && !zeiten.includes(wert)) {
    zeiten.push(wert);
    zeiten.sort();
  }
  return h('select', { class: 'feld' },
    ...zeiten.map((z) => h('option', { value: z, text: z, selected: z === wert ? 'selected' : null }))
  );
}

/**
 * Foto eines Gerichts waehlen, verkleinern und hochladen. Wie fotoFeld()
 * beim Truck, nur landet das Bild im Ordner des Trucks neben dessen
 * eigenem Foto (die Zugriffsregel prueft nur den Truck, nicht die Datei).
 * Braucht ein schon gespeichertes Gericht, wegen dessen Kennung.
 */
function gerichtFotoFeld(ctx, truckId, posten) {
  const bild = h('img', { alt: '', hidden: !posten.foto });
  if (posten.foto) bild.src = posten.foto;
  const leer = h('div', { class: 'foto-leer', hidden: !!posten.foto });
  const vorschau = h('div', { class: 'foto-vorschau', style: 'max-width:220px' }, bild, leer);

  const fehlerEl = h('p', { class: 'feld-fehler' });
  const wahl = h('input', {
    type: 'file', accept: 'image/jpeg,image/png,image/webp', hidden: true
  });
  const waehlen = h('button', { class: 'knopf knopf-rand', type: 'button', text: posten.foto ? 'Foto ersetzen' : 'Foto wählen' });
  const weg = h('button', { class: 'knopf knopf-rand', type: 'button', text: 'Entfernen', hidden: !posten.foto });

  let letzteVorschau = null;
  const zeigen = (adresse) => {
    vorschauWeg(letzteVorschau);
    letzteVorschau = adresse && adresse.startsWith('blob:') ? adresse : null;
    bild.src = adresse || '';
    bild.hidden = !adresse;
    leer.hidden = !!adresse;
    weg.hidden = !adresse;
    waehlen.textContent = adresse ? 'Foto ersetzen' : 'Foto wählen';
  };

  const speichern = async (foto) => {
    const voll = await daten.menuPostenSpeichern(truckId, {
      id: posten.id, name: posten.name, beschreibung: posten.beschreibung,
      preis: posten.preis, verfuegbar: posten.verfuegbar, foto
    });
    posten.foto = voll.foto;
  };

  waehlen.addEventListener('click', () => wahl.click());
  wahl.addEventListener('change', async () => {
    const datei = wahl.files && wahl.files[0];
    wahl.value = '';
    if (!datei) return;
    fehlerEl.textContent = '';
    waehlen.disabled = true;
    waehlen.textContent = 'Wird geladen…';
    try {
      const { blob, adresse } = await bildAufbereiten(datei);
      zeigen(adresse);
      const url = await daten.fotoHochladen(truckId, blob);
      await speichern(url);
      zeigen(url);
      meldung('Foto gespeichert');
      ctx.neuZeichnen();
    } catch (e) {
      fehlerEl.textContent = e.message;
      zeigen(posten.foto || null);
    } finally {
      waehlen.disabled = false;
    }
  });

  weg.addEventListener('click', async () => {
    fehlerEl.textContent = '';
    try {
      await speichern(null);
      zeigen(null);
      meldung('Foto entfernt');
      ctx.neuZeichnen();
    } catch (e) { fehlerEl.textContent = e.message; }
  });

  return h('div', { class: 'block' },
    h('label', { text: 'Foto' }),
    vorschau,
    h('p', { class: 'klein gedimmt', text: 'Ein Bild vom Gericht. Wird vor dem Hochladen verkleinert, der Aufnahmeort fällt dabei weg.' }),
    fehlerEl,
    h('div', { style: 'display:flex;gap:10px;flex-wrap:wrap' }, waehlen, weg),
    wahl
  );
}

function gerichtFenster(ctx, truckId, posten) {
  const name = h('input', { class: 'feld', type: 'text', maxlength: '80', value: posten?.name || '', placeholder: 'Zum Beispiel Cheeseburger' });
  const text = h('textarea', { class: 'feld', maxlength: '200', placeholder: 'Zutaten (freiwillig)' }, posten?.beschreibung || '');
  const preis = h('input', { class: 'feld', type: 'text', inputmode: 'decimal', value: posten ? frankenText(posten.preis) : '', placeholder: '12.50' });
  const verfuegbar = h('input', { type: 'checkbox', checked: posten ? posten.verfuegbar !== false : true, style: 'width:22px;height:22px' });
  const fehlerEl = h('p', { class: 'feld-fehler' });
  let zu;

  const speichern = h('button', { class: 'knopf knopf-haupt', type: 'button', text: 'Speichern' });
  speichern.addEventListener('click', async () => {
    fehlerEl.textContent = '';
    const rappen = zuRappen(preis.value);
    if (rappen === null) { fehlerEl.textContent = 'Preis als Zahl eingeben, zum Beispiel 12.50'; preis.focus(); return; }
    if (name.value.trim().length < 2) { fehlerEl.textContent = 'Name fehlt'; name.focus(); return; }
    try {
      const gespeichert = await daten.menuPostenSpeichern(truckId, {
        id: posten?.id, name: name.value, beschreibung: text.value,
        preis: rappen, verfuegbar: verfuegbar.checked, foto: posten?.foto || null
      });
      // Ein neues Gericht gehoert ins heutige Angebot. Wer es anlegt, will
      // es verkaufen, und zwei getrennte Schritte dafuer versteht niemand.
      if (!posten && gespeichert?.id && verfuegbar.checked) {
        const tag = isoTag();
        const jetzt = await daten.tagesmenuIds(truckId, tag);
        if (!jetzt.includes(gespeichert.id)) {
          await daten.tagesmenuSetzen(truckId, tag, [...jetzt, gespeichert.id]);
        }
      }
      meldung(posten ? 'Gespeichert' : 'Gericht angelegt und ins Angebot heute gesetzt');
      zu();
      ctx.neuZeichnen();
    } catch (e) { fehlerEl.textContent = e.message; }
  });

  const fuss = [speichern];
  if (posten) {
    fuss.unshift(h('button', {
      class: 'knopf knopf-rot', type: 'button', text: 'Löschen',
      onclick: async () => {
        if (!(await frage({ titel: 'Gericht löschen?', text: `${posten.name} wird aus allen Tagesmenüs entfernt.`, jaText: 'Löschen', gefaehrlich: true }))) return;
        try { await daten.menuPostenEntfernen(truckId, posten.id); meldung('Gelöscht'); zu(); ctx.neuZeichnen(); }
        catch (e) { meldung(e.message, 'fehler'); }
      }
    }));
  }

  zu = fenster({
    titel: posten ? 'Gericht bearbeiten' : 'Neues Gericht',
    rumpf: h('div', { class: 'block' },
      h('div', { class: 'feld-gruppe' }, h('label', { text: 'Name' }), name),
      h('div', { class: 'feld-gruppe' }, h('label', { text: 'Beschreibung' }), text),
      h('div', { class: 'feld-gruppe' }, h('label', { text: 'Preis in Franken' }), preis),
      h('label', { style: 'display:flex;align-items:center;gap:10px;min-height:44px;cursor:pointer' },
        verfuegbar, h('span', { text: 'Verfügbar' })),
      fehlerEl,
      posten ? h('div', { class: 'trenner', style: 'margin:8px 0' }) : null,
      posten
        ? gerichtFotoFeld(ctx, truckId, posten)
        : h('p', { class: 'klein gedimmt', text: 'Ein Foto lässt sich hinzufügen, sobald das Gericht gespeichert ist.' })
    ),
    fuss
  });
}

/* ---------- Standort ---------- */

async function tabStandort(ctx, truck, rumpf) {
  const heute = isoTag();
  const plaene = (await daten.planFuerTruck(truck.id))
    .filter((p) => p.tag >= heute)
    .sort((a, b) => a.tag.localeCompare(b.tag));
  const spots = await daten.spots();
  const alleplaene = await daten.plan();

  for (const tag of [heute, isoTag(new Date(Date.now() + 86400000))]) {
    const p = plaene.find((x) => x.tag === tag);
    const karteHalter = p ? h('div', { class: 'mini-karte' }) : null;
    const block = h('div', { class: 'block', style: 'gap:8px' },
      h('h2', { class: 't3', text: `Standort ${tagName(tag)}` })
    );
    if (p) {
      if (karteHalter) {
        block.append(karteHalter);
        ctx.nachAnzeige(() => miniKarte(karteHalter, { lat: p.lat, lon: p.lon, thema: ctx.thema(), foto: truck.foto }));
      }
      block.append(
        h('div', { class: 'feldkarte' },
          reihe({ titel: p.adresse, text: `${p.von} bis ${p.bis}${p.spotId ? ' · Platz des Betreibers' : ' · eigener Ort'}` }),
          reihe({
            titel: p.ausverkauft ? 'Ausverkauft' : 'Nimmt Bestellungen',
            text: p.ausverkauft ? 'Kunden können nicht mehr vorbestellen' : 'Zum Umschalten antippen',
            rechts: p.ausverkauft ? h('span', { class: 'marke marke-rot', text: 'Aus' }) : h('span', { class: 'marke marke-offen', text: 'An' }),
            aufKlick: async () => {
              try {
                await daten.planSpeichern(truck.id, { ...p, ausverkauft: !p.ausverkauft });
                ctx.neuZeichnen();
              } catch (e) { meldung(e.message, 'fehler'); }
            }
          })
        ),
        h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap' },
          h('button', { class: 'knopf knopf-rand', type: 'button', onclick: () => standortFenster(ctx, truck, tag, p, spots, alleplaene) }, 'Ändern'),
          h('button', { class: 'knopf knopf-rand', type: 'button', onclick: () => uebernehmenFenster(ctx, truck, p, plaene, alleplaene) }, 'Für weitere Tage'),
          h('button', {
            class: 'knopf knopf-rot', type: 'button',
            onclick: async () => {
              if (!(await frage({ titel: 'Standort entfernen?', text: `Für ${tagName(tag)} ist dann kein Standort eingetragen.`, jaText: 'Entfernen', gefaehrlich: true }))) return;
              try { await daten.planEntfernen(truck.id, tag); meldung('Entfernt'); ctx.neuZeichnen(); }
              catch (e) { meldung(e.message, 'fehler'); }
            }
          }, 'Entfernen')
        )
      );
    } else {
      block.append(
        h('p', { class: 'gedimmt', text: 'Kein Standort eingetragen. Ohne Standort erscheint der Truck nicht in der App.' }),
        h('button', {
          class: 'knopf knopf-haupt knopf-breit', type: 'button',
          onclick: () => standortFenster(ctx, truck, tag, null, spots, alleplaene)
        }, zeichen('plus'), 'Standort eintragen')
      );
    }
    rumpf.append(block);
  }

  // Weitere Tage. Ohne das muesste ein Truck jeden Morgen von vorne
  // anfangen, auch wenn er die ganze Woche am selben Ort steht.
  const spaeter = plaene.filter((p) => p.tag > isoTag(new Date(Date.now() + 86400000)));
  const spaeterBlock = h('div', { class: 'block', style: 'gap:8px' }, h('h2', { class: 't3', text: 'Später' }));
  if (spaeter.length) {
    const karte = h('div', { class: 'feldkarte' });
    for (const p of spaeter) {
      karte.append(reihe({
        titel: datum(`${p.tag}T12:00:00`),
        text: `${p.adresse} · ${p.von} bis ${p.bis}`,
        aufKlick: () => standortFenster(ctx, truck, p.tag, p, spots, alleplaene)
      }));
    }
    spaeterBlock.append(karte);
  } else {
    spaeterBlock.append(h('p', { class: 'gedimmt', text: 'Für die Tage danach ist nichts eingetragen.' }));
  }
  spaeterBlock.append(h('button', {
    class: 'knopf knopf-rand', type: 'button',
    onclick: () => standortFenster(ctx, truck, null, null, spots, alleplaene, plaene)
  }, zeichen('plus'), 'Weiteren Tag eintragen'));
  rumpf.append(spaeterBlock);

  // Gleich nach dem Eintragen fehlt nur noch der Standort. Darum geht das
  // Fenster dafuer von selbst auf.
  if (sessionStorage.getItem('standort-sofort') && !plaene.some((p) => p.tag === heute)) {
    sessionStorage.removeItem('standort-sofort');
    standortFenster(ctx, truck, heute, null, spots, alleplaene);
  }
}

/** Die naechsten 14 Tage ab morgen, als ISO-Tage. */
function naechsteTage(ab = 1, anzahl = 14) {
  const liste = [];
  for (let i = ab; i < ab + anzahl; i += 1) {
    liste.push(isoTag(new Date(Date.now() + i * 86400000)));
  }
  return liste;
}

/**
 * Einen bestehenden Standort auf weitere Tage uebernehmen. Ein Truck
 * steht oft die ganze Woche am selben Ort; ohne das waere das jeden Tag
 * dieselbe Eingabe.
 */
function uebernehmenFenster(ctx, truck, p, plaene, alleplaene) {
  const gewaehlt = new Set();
  const fehlerEl = h('p', { class: 'feld-fehler' });
  const karte = h('div', { class: 'feldkarte' });

  for (const tag of naechsteTage(1, 14)) {
    if (tag === p.tag) continue;
    const schon = plaene.find((x) => x.tag === tag);
    const besetzt = p.spotId
      && alleplaene.find((x) => x.spotId === p.spotId && x.tag === tag && x.truckId !== truck.id);
    const haken = h('span', { class: 'reihe-haken' });
    const zeile = reihe({
      titel: `${wochentag(tag)}, ${datum(`${tag}T12:00:00`)}`,
      text: besetzt ? 'Platz an diesem Tag schon vergeben'
        : schon ? `Bisher: ${schon.adresse}` : 'Frei',
      rechts: besetzt ? h('span', { class: 'marke marke-rot', text: 'Belegt' }) : haken,
      aufKlick: besetzt ? null : () => {
        if (gewaehlt.has(tag)) { gewaehlt.delete(tag); haken.replaceChildren(); }
        else { gewaehlt.add(tag); haken.replaceChildren(zeichen('haken')); }
      }
    });
    karte.append(zeile);
  }

  let zu;
  const speichern = h('button', { class: 'knopf knopf-haupt', type: 'button', text: 'Übernehmen' });
  speichern.addEventListener('click', async () => {
    fehlerEl.textContent = '';
    if (!gewaehlt.size) { fehlerEl.textContent = 'Zuerst mindestens einen Tag wählen'; return; }
    let fertig = 0;
    const schiefgelaufen = [];
    for (const tag of [...gewaehlt].sort()) {
      try {
        await daten.planSpeichern(truck.id, {
          tag, von: p.von, bis: p.bis, spotId: p.spotId || undefined,
          adresse: p.adresse, lat: p.lat, lon: p.lon, ausverkauft: false
        });
        fertig += 1;
      } catch (e) {
        schiefgelaufen.push(`${datum(`${tag}T12:00:00`)}: ${e.message}`);
      }
    }
    if (schiefgelaufen.length) { fehlerEl.textContent = schiefgelaufen.join(' · '); }
    if (fertig) {
      meldung(fertig === 1 ? 'Für einen weiteren Tag eingetragen' : `Für ${fertig} weitere Tage eingetragen`);
      if (!schiefgelaufen.length) zu();
      ctx.neuZeichnen();
    }
  });

  zu = fenster({
    titel: 'Für weitere Tage',
    rumpf: h('div', { class: 'block' },
      h('p', { class: 'gedimmt', text: `${p.adresse} · ${p.von} bis ${p.bis}` }),
      karte,
      fehlerEl
    ),
    fuss: [speichern]
  });
}

function standortFenster(ctx, truck, tag, bestehend, spots, alleplaene, plaene = null) {
  // Ohne Tag waehlt man ihn im Fenster: so kommt man auch an die Tage
  // nach morgen heran.
  const tagWahl = !tag ? h('select', { class: 'feld' }) : null;
  if (tagWahl) {
    for (const t of naechsteTage(2, 14)) {
      const schon = (plaene || []).find((x) => x.tag === t);
      tagWahl.append(h('option', {
        value: t,
        text: `${wochentag(t)}, ${datum(`${t}T12:00:00`)}${schon ? ' · schon eingetragen' : ''}`
      }));
    }
    tag = tagWahl.value;
    tagWahl.addEventListener('change', () => { tag = tagWahl.value; gewaehlterSpot = null; zeichnen(); });
  }
  const freiePlaetze = () => spots.filter((s) => {
    const belegt = alleplaene.find((p) => p.spotId === s.id && p.tag === tag && p.truckId !== truck.id);
    return !belegt;
  });

  let art = bestehend?.spotId || !bestehend ? 'platz' : 'eigen';
  let gewaehlterSpot = bestehend?.spotId || null;
  let eigenerOrt = bestehend && !bestehend.spotId ? { lat: bestehend.lat, lon: bestehend.lon } : null;

  const von = zeitFeld(bestehend?.von || '11:00');
  const bis = zeitFeld(bestehend?.bis || '14:00');
  // Wie lange am selben Ort. Wer eine Woche auf derselben Baustelle steht,
  // traegt das einmal ein statt fuenfmal.
  const dauer = h('select', { class: 'feld' });
  for (const [n, text] of [[1, 'Nur an diesem Tag'], [2, '2 Tage'], [3, '3 Tage'], [5, '5 Tage'], [7, '1 Woche'], [14, '2 Wochen']]) {
    dauer.append(h('option', { value: String(n), text }));
  }
  const adresse = h('input', { class: 'feld', type: 'text', maxlength: '160', value: bestehend && !bestehend.spotId ? bestehend.adresse : '', placeholder: 'Strasse, PLZ Ort' });
  const fehlerEl = h('p', { class: 'feld-fehler' });
  const inhalt = h('div');

  const zeichnen = () => {
    inhalt.replaceChildren();
    if (art === 'platz') {
      const frei = freiePlaetze();
      if (!frei.length) {
        inhalt.append(h('p', { class: 'gedimmt klein', text: 'Für diesen Tag ist kein Platz des Betreibers mehr frei.' }));
      }
      const karte = h('div', { class: 'feldkarte' });
      for (const s of frei) {
        karte.append(reihe({
          titel: s.adresse,
          text: `${SPOT_ARTEN[s.art] || s.art} · ${s.personen} Personen vor Ort${s.strom ? ' · Strom' : ''}`,
          rechts: gewaehlterSpot === s.id ? h('span', { class: 'reihe-haken' }, zeichen('haken')) : null,
          aufKlick: () => { gewaehlterSpot = s.id; zeichnen(); }
        }));
      }
      inhalt.append(karte);
    } else {
      const kartenHalter = h('div', { class: 'mini-karte', style: 'height:220px' });
      inhalt.append(
        h('div', { class: 'feld-gruppe' }, h('label', { text: 'Adresse' }), adresse),
        h('p', { class: 'klein gedimmt', text: 'Auf die Karte tippen, um den Punkt zu setzen.' }),
        kartenHalter
      );
      setTimeout(() => {
        const k = wahlKarte(kartenHalter, {
          lat: eigenerOrt?.lat, lon: eigenerOrt?.lon, thema: ctx.thema(),
          aufWahl: (o) => { eigenerOrt = o; }
        });
        if (k) setTimeout(() => k.karte.resize(), 60);
      }, 40);
    }
  };

  const artLeiste = h('div', { class: 'tabs', role: 'tablist' },
    h('button', { type: 'button', role: 'tab', 'aria-selected': art === 'platz' ? 'true' : 'false', text: 'Platz des Betreibers',
      onclick: (e) => { art = 'platz'; setzeTab(e.currentTarget); zeichnen(); } }),
    h('button', { type: 'button', role: 'tab', 'aria-selected': art === 'eigen' ? 'true' : 'false', text: 'Eigener Ort',
      onclick: (e) => { art = 'eigen'; setzeTab(e.currentTarget); zeichnen(); } })
  );
  function setzeTab(aktiv) {
    for (const b of artLeiste.children) b.setAttribute('aria-selected', b === aktiv ? 'true' : 'false');
  }

  let zu;
  const speichern = h('button', { class: 'knopf knopf-haupt', type: 'button', text: 'Speichern' });
  speichern.addEventListener('click', async () => {
    fehlerEl.textContent = '';
    const eintrag = { tag, von: von.value, bis: bis.value, ausverkauft: bestehend?.ausverkauft || false };
    if (art === 'platz') {
      if (!gewaehlterSpot) { fehlerEl.textContent = 'Zuerst einen Platz wählen'; return; }
      eintrag.spotId = gewaehlterSpot;
    } else {
      if (adresse.value.trim().length < 3) { fehlerEl.textContent = 'Adresse eintragen, damit Kunden den Ort finden'; adresse.focus(); return; }
      if (!eigenerOrt) { fehlerEl.textContent = 'Zuerst einen Punkt auf der Karte setzen'; return; }
      eintrag.adresse = adresse.value;
      eintrag.lat = eigenerOrt.lat;
      eintrag.lon = eigenerOrt.lon;
    }
    try {
      await daten.planSpeichern(truck.id, eintrag);
    } catch (e) {
      fehlerEl.textContent = e.code === 'besetzt'
        ? 'Dieser Platz ist an diesem Tag schon vergeben. Einen anderen wählen.'
        : e.message;
      return;
    }
    // Weitere Tage am selben Ort. Ein besetzter Tag haelt die anderen nicht auf.
    const tage = Number(dauer.value) || 1;
    const besetzt = [];
    for (let i = 1; i < tage; i += 1) {
      const t = isoTag(new Date(new Date(`${tag}T12:00:00`).getTime() + i * 86400000));
      try { await daten.planSpeichern(truck.id, { ...eintrag, tag: t, ausverkauft: false }); }
      catch { besetzt.push(datum(`${t}T12:00:00`)); }
    }
    meldung(tage > 1 ? `Standort für ${tage - besetzt.length} Tage gespeichert` : 'Standort gespeichert');
    if (besetzt.length) meldung(`Schon vergeben: ${besetzt.join(', ')}`, 'fehler');
    zu();
    ctx.neuZeichnen();
  });

  zeichnen();
  zu = fenster({
    titel: tagWahl ? 'Weiterer Tag' : `Standort ${tagName(tag)}`,
    rumpf: h('div', { class: 'block' },
      tagWahl ? h('div', { class: 'feld-gruppe' }, h('label', { text: 'Tag' }), tagWahl) : null,
      h('div', { style: 'display:flex;gap:10px' },
        h('div', { class: 'feld-gruppe', style: 'flex:1 1 0' }, h('label', { text: 'Von' }), von),
        h('div', { class: 'feld-gruppe', style: 'flex:1 1 0' }, h('label', { text: 'Bis' }), bis)
      ),
      h('div', { class: 'feld-gruppe' }, h('label', { text: 'Wie lange hier' }), dauer),
      artLeiste,
      inhalt,
      fehlerEl
    ),
    fuss: [speichern]
  });
}

/* ---------- Profil ---------- */

async function tabProfil(ctx, truck, rumpf) {
  const name = h('input', { class: 'feld', type: 'text', maxlength: '60', value: truck.name });
  const kueche = h('input', { class: 'feld', type: 'text', maxlength: '40', value: truck.kueche || '', placeholder: 'Zum Beispiel Burger' });
  const beschreibung = h('textarea', { class: 'feld', maxlength: '500', placeholder: 'Was macht diesen Truck aus?' }, truck.beschreibung || '');
  const telefon = h('input', { class: 'feld', type: 'tel', maxlength: '30', value: truck.telefon || '', placeholder: '+41 41 000 00 00' });
  const vorbestellung = h('input', { type: 'checkbox', checked: !!truck.vorbestellung, style: 'width:22px;height:22px' });
  const zahlungen = {};
  const zahlungZeile = h('div', { style: 'display:flex;flex-direction:column;gap:2px' });
  for (const [k, t] of [['bar', 'Bargeld'], ['twint', 'Twint'], ['karte', 'Karte']]) {
    zahlungen[k] = h('input', { type: 'checkbox', checked: (truck.zahlung || []).includes(k), style: 'width:22px;height:22px' });
    zahlungZeile.append(h('label', { style: 'display:flex;align-items:center;gap:10px;min-height:44px;cursor:pointer' },
      zahlungen[k], h('span', { text: t })));
  }
  const fehlerEl = h('p', { class: 'feld-fehler' });

  const fotoBlock = fotoFeld(ctx, truck);

  const speichern = h('button', { class: 'knopf knopf-haupt knopf-breit', type: 'button', text: 'Speichern' });
  speichern.addEventListener('click', async () => {
    fehlerEl.textContent = '';
    try {
      await daten.truckSpeichern(truck.id, {
        name: name.value, kueche: kueche.value, beschreibung: beschreibung.value,
        telefon: telefon.value, vorbestellung: vorbestellung.checked,
        zahlung: Object.entries(zahlungen).filter(([, el]) => el.checked).map(([k]) => k)
      });
      meldung('Gespeichert');
      ctx.neuZeichnen();
    } catch (e) { fehlerEl.textContent = e.message; }
  });

  rumpf.append(
    h('div', { class: 'block' },
      h('div', { class: 'feld-gruppe' }, h('label', { text: 'Name' }), name),
      h('div', { class: 'feld-gruppe' }, h('label', { text: 'Küche' }), kueche),
      h('div', { class: 'feld-gruppe' }, h('label', { text: 'Beschreibung' }), beschreibung),
      h('div', { class: 'feld-gruppe' }, h('label', { text: 'Telefon' }), telefon),
      h('div', { class: 'feld-gruppe' }, h('label', { text: 'Zahlung vor Ort' }), zahlungZeile),
      h('label', { style: 'display:flex;align-items:center;gap:10px;min-height:44px;cursor:pointer' },
        vorbestellung, h('span', { text: 'Vorbestellen über die App erlauben' })),
      fehlerEl,
      speichern,
      h('div', { class: 'trenner', style: 'margin:8px 0' }),
      fotoBlock,
      h('div', { class: 'trenner', style: 'margin:8px 0' }),
      linkBlock(truck),
      h('div', { class: 'trenner', style: 'margin:8px 0' }),
      pushSchalter({
        titel: 'Meldungen',
        hinweis: 'Eine Meldung auf dieses Gerät, sobald eine neue Bestellung kommt.'
      }),
      h('button', {
        class: 'knopf knopf-rand knopf-breit', type: 'button',
        onclick: async () => { signalZuruecksetzen(); await daten.abmelden(); meldung('Abgemeldet'); ctx.router.geh('profil'); }
      }, 'Abmelden')
    )
  );
}

/**
 * Der eigene Link. Damit kommt ein Gast direkt auf diesen Truck, ohne
 * suchen zu muessen. Gedacht fuer die Scheibe am Wagen und fuer Social.
 */
function linkBlock(truck) {
  const url = appUrl(`truck/${truck.id}`);
  return h('div', { class: 'block', style: 'gap:8px' },
    h('h2', { class: 't3', text: 'Dein Link' }),
    h('p', { class: 'klein gedimmt', text: 'Führt direkt auf deine Seite mit Standort und Tagesmenü.' }),
    h('div', { class: 'feldkarte', style: 'padding:12px 14px' },
      h('div', { class: 'klein', style: 'word-break:break-all', text: url })
    ),
    h('div', { class: 'knopf-paar' },
      h('button', {
        class: 'knopf knopf-rand', type: 'button',
        onclick: () => teilen({ titel: truck.name, text: `${truck.name} auf Truckify`, url })
      }, 'Teilen'),
      h('button', {
        class: 'knopf knopf-rand', type: 'button',
        onclick: async () => {
          try { await navigator.clipboard.writeText(url); meldung('Link kopiert'); }
          catch { meldung('Kopieren hat nicht geklappt', 'fehler'); }
        }
      }, 'Kopieren')
    ),
    qrBlock(truck, url)
  );
}

/** QR-Code zum Link, dazu ein Aushang zum Ausdrucken fuer den Truck. */
function qrBlock(truck, url) {
  let svg;
  try { svg = qrSvg(url, { groesse: 168 }); } catch { return null; }
  const bild = h('div', { class: 'qr-bild' });
  bild.innerHTML = svg; // selbst erzeugt, enthaelt keinen fremden Text

  const drucken = () => {
    let halter = document.getElementById('druck');
    if (!halter) {
      halter = h('div', { id: 'druck', 'aria-hidden': 'true' });
      document.body.append(halter);
    }
    const qr = h('div', { class: 'druck-qr' });
    qr.innerHTML = qrSvg(url, { groesse: 420 });
    halter.replaceChildren(
      h('div', { class: 'druck-name', text: truck.name }),
      h('div', { class: 'druck-zeile', text: 'Menü ansehen, vorbestellen, abholen.' }),
      qr,
      h('div', { class: 'druck-zeile', text: 'Mit der Handykamera scannen' }),
      h('div', { class: 'druck-url', text: url.replace(/^https?:\/\//, '') }),
      h('div', { class: 'druck-marke', text: 'Truckify' })
    );
    window.print();
  };

  return h('div', { class: 'qr-zeile' },
    bild,
    h('div', { class: 'block', style: 'gap:8px' },
      h('p', { class: 'klein gedimmt', text: 'Für die Theke oder das Fenster: Wer scannt, landet direkt auf deiner Seite und kann vorbestellen.' }),
      h('button', { class: 'knopf knopf-rand', type: 'button', onclick: drucken }, 'Aushang drucken')
    )
  );
}

/**
 * Foto des Trucks waehlen, verkleinern und hochladen. Das Bild wird im
 * Browser neu gerechnet, das entfernt den Aufnahmeort und begrenzt die
 * Groesse. Erst danach geht es in den Speicher.
 */
function fotoFeld(ctx, truck) {
  const bild = h('img', { alt: '', hidden: !truck.foto });
  if (truck.foto) bild.src = truck.foto;
  const leer = h('div', { class: 'foto-leer', hidden: !!truck.foto });
  const vorschau = h('div', { class: 'foto-vorschau' }, bild, leer);

  const fehlerEl = h('p', { class: 'feld-fehler' });
  const wahl = h('input', {
    type: 'file', accept: 'image/jpeg,image/png,image/webp', hidden: true
  });
  const waehlen = h('button', { class: 'knopf knopf-rand', type: 'button', text: truck.foto ? 'Foto ersetzen' : 'Foto wählen' });
  const weg = h('button', { class: 'knopf knopf-rand', type: 'button', text: 'Entfernen', hidden: !truck.foto });

  let letzteVorschau = null;
  const zeigen = (adresse) => {
    vorschauWeg(letzteVorschau);
    letzteVorschau = adresse && adresse.startsWith('blob:') ? adresse : null;
    bild.src = adresse || '';
    bild.hidden = !adresse;
    leer.hidden = !!adresse;
    weg.hidden = !adresse;
    waehlen.textContent = adresse ? 'Foto ersetzen' : 'Foto wählen';
  };

  waehlen.addEventListener('click', () => wahl.click());
  wahl.addEventListener('change', async () => {
    const datei = wahl.files && wahl.files[0];
    wahl.value = '';
    if (!datei) return;
    fehlerEl.textContent = '';
    waehlen.disabled = true;
    waehlen.textContent = 'Wird geladen…';
    try {
      const { blob, adresse } = await bildAufbereiten(datei);
      zeigen(adresse);
      const url = await daten.fotoHochladen(truck.id, blob);
      await daten.truckSpeichern(truck.id, { foto: url });
      zeigen(url);
      meldung('Foto gespeichert');
      ctx.neuZeichnen();
    } catch (e) {
      fehlerEl.textContent = e.message;
      zeigen(truck.foto || null);
    } finally {
      waehlen.disabled = false;
    }
  });

  weg.addEventListener('click', async () => {
    fehlerEl.textContent = '';
    try {
      await daten.truckSpeichern(truck.id, { foto: null });
      zeigen(null);
      meldung('Foto entfernt');
      ctx.neuZeichnen();
    } catch (e) { fehlerEl.textContent = e.message; }
  });

  return h('div', { class: 'block' },
    h('label', { text: 'Foto' }),
    vorschau,
    h('p', { class: 'klein gedimmt', text: 'Ein Bild vom Truck. Es wird vor dem Hochladen verkleinert, der Aufnahmeort fällt dabei weg.' }),
    fehlerEl,
    h('div', { style: 'display:flex;gap:10px;flex-wrap:wrap' }, waehlen, weg),
    wahl
  );
}
