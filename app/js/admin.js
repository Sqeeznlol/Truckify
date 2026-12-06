// Verwaltung für den Betreiber: Plaetze, Trucks, Meldungen, Einstellungen.

import {
  h, chf, datum, uhr, isoTag, tagName, zeichen, leerZustand, reihe,
  meldung, fenster, frage
} from './core.js';
import { daten, mitDatenbank, SPOT_ARTEN } from './data.js';
import { emailAnmeldung, googleKnopf } from './anmeldung.js';
import { wahlKarte, miniKarte } from './map.js';
import { konfig, impressumVollstaendig } from './konfig.js';
import { platzZeilenLesen, plaetzeOrten } from './plaetze.js';

const TABS = [
  ['plaetze', 'Plätze'],
  ['trucks', 'Trucks'],
  ['meldungen', 'Meldungen'],
  ['einstellungen', 'Einstellungen']
];

export async function ansichtAdmin(ctx, tab = 'plaetze') {
  if (!(await daten.istAdmin())) return anmeldeAnsicht(ctx);

  const aktiv = TABS.some(([k]) => k === tab) ? tab : 'plaetze';
  const rumpf = h('div', { class: 'block', style: 'margin-top:20px' });

  const leiste = h('div', { class: 'tabs', role: 'tablist' },
    ...TABS.map(([k, t]) => h('button', {
      type: 'button', role: 'tab', 'aria-selected': k === aktiv ? 'true' : 'false', text: t,
      onclick: () => ctx.router.ersetze(`admin/${k}`)
    }))
  );

  const wurzel = h('div', { class: 'block' },
    h('h1', { class: 't1', text: 'Verwaltung' }),
    leiste,
    rumpf
  );

  if (aktiv === 'plaetze') await tabPlaetze(ctx, rumpf);
  else if (aktiv === 'trucks') await tabTrucks(ctx, rumpf);
  else if (aktiv === 'meldungen') await tabMeldungen(ctx, rumpf);
  else await tabEinstellungen(ctx, rumpf);

  return { art: 'breit', titel: 'Verwaltung', zurueck: true, el: wurzel, lebend: true };
}

function anmeldeAnsicht(ctx) {
  const wurzel = h('div', { class: 'block' },
    h('h1', { class: 't1', text: 'Verwaltung' }),
    h('p', { class: 'gedimmt', text: 'Plätze anlegen, Trucks prüfen, Meldungen ansehen.' })
  );

  if (mitDatenbank) {
    wurzel.append(
      h('div', { class: 'block', style: 'gap:10px;max-width:420px' },
        h('p', { class: 'gedimmt', text: 'Betreiber ist, wer in der Tabelle admins steht. Mit dem Google-Konto anmelden.' }),
        googleKnopf(ctx)
      ),
      h('div', { class: 'trenner' }),
      emailAnmeldung(ctx, { hinweis: 'Oder einen Link per E-Mail bekommen.' })
    );
  } else {
    wurzel.append(
      h('div', { class: 'feldkarte', style: 'padding:14px' },
        h('p', { class: 'klein gedimmt', text: 'Ohne Datenbank wird die Anmeldung nur nachgestellt. Wer in der Tabelle «admins» steht, sieht die Verwaltung spaeter mit seinem Google-Konto.' })
      ),
      h('button', {
        class: 'knopf knopf-haupt knopf-breit', type: 'button',
        onclick: async () => {
          await daten.anmelden('admin');
          meldung('Angemeldet als Betreiber');
          ctx.router.geh('admin/plaetze');
        }
      }, 'Als Betreiber anmelden')
    );
  }
  return { art: 'breit', titel: 'Verwaltung', zurueck: true, el: wurzel };
}

/* ---------- Plaetze ---------- */

async function tabPlaetze(ctx, rumpf) {
  const [spots, plan, trucks] = await Promise.all([daten.spots(), daten.plan(), daten.trucks({ alle: true })]);
  const heute = isoTag();

  rumpf.append(
    h('div', { class: 'gitter' },
      kennzahl('Plätze', String(spots.length)),
      kennzahl('Heute belegt', String(plan.filter((p) => p.spotId).length)),
      kennzahl('Personen vor Ort', String(spots.reduce((s, x) => s + (x.personen || 0), 0)))
    )
  );

  // Die beiden Knoepfe stehen oben. Unten waeren sie bei zwanzig Plaetzen
  // nur noch mit Scrollen erreichbar.
  rumpf.append(h('div', { class: 'knopf-paar' },
    h('button', {
      class: 'knopf knopf-rand', type: 'button',
      onclick: () => platzFenster(ctx, null)
    }, zeichen('plus'), 'Platz anlegen'),
    h('button', {
      class: 'knopf knopf-rand', type: 'button',
      onclick: () => importFenster(ctx)
    }, 'Liste einlesen')
  ));

  if (!spots.length) {
    rumpf.append(leerZustand('Noch kein Platz', 'Einzeln anlegen, oder eine Liste aus den Baugesuchen einlesen.'));
  } else {
    const karte = h('div', { class: 'feldkarte' });
    for (const s of spots) {
      const belegt = plan.find((p) => p.spotId === s.id && p.tag === heute);
      const truck = belegt ? trucks.find((t) => t.id === belegt.truckId) : null;
      karte.append(reihe({
        titel: s.adresse,
        text: [
          SPOT_ARTEN[s.art] || s.art,
          `${s.personen} Personen`,
          s.strom ? 'Strom' : 'kein Strom',
          truck ? `heute: ${truck.name}` : 'heute frei'
        ].join(' · '),
        marke: truck ? h('span', { class: 'marke marke-blau', text: 'Belegt' }) : null,
        pfeil: true,
        aufKlick: () => platzFenster(ctx, s)
      }));
    }
    rumpf.append(karte);
  }
}

/**
 * Mehrere Plaetze aus einer Liste. Gedacht fuer Baugesuche, die die
 * Gemeinden veroeffentlichen: kopieren, einfuegen, einlesen. Die App
 * setzt den Punkt in die Ortsmitte, genau macht ihn der Mensch danach.
 */
function importFenster(ctx) {
  const feld = h('textarea', {
    class: 'feld', rows: '7',
    placeholder: 'Baarerstrasse 12, 6300 Zug; baustelle; 40; strom\nSeestrasse 8, 6330 Cham; zwischennutzung; 25'
  });
  const liste = h('div', { class: 'block', style: 'gap:8px' });
  const fehlerEl = h('p', { class: 'feld-fehler' });
  let bereit = [];
  let zu;

  const anlegen = h('button', { class: 'knopf knopf-haupt', type: 'button', text: 'Plätze anlegen', disabled: true });

  const lesen = h('button', { class: 'knopf knopf-rand', type: 'button', text: 'Einlesen' });
  lesen.addEventListener('click', async () => {
    fehlerEl.textContent = '';
    liste.replaceChildren();
    lesen.disabled = true;
    try {
      const roh = platzZeilenLesen(feld.value);
      if (!roh.length) { fehlerEl.textContent = 'Keine Zeile erkannt.'; return; }
      const geprueft = await plaetzeOrten(roh, (t, n) => daten.orteSuchen(t, n));
      bereit = geprueft.filter((p) => !p.fehler);

      const karte = h('div', { class: 'feldkarte' });
      for (const p of geprueft) {
        karte.append(reihe({
          titel: p.adresse,
          text: p.fehler
            ? p.fehler
            : [SPOT_ARTEN[p.art], `${p.personen} Personen`, p.strom ? 'Strom' : 'kein Strom', `Ort ${p.ort}`].join(' · '),
          marke: p.fehler ? h('span', { class: 'marke', text: 'Fehlt' }) : null
        }));
      }
      liste.append(karte);
      liste.append(h('p', { class: 'klein gedimmt',
        text: `${bereit.length} von ${geprueft.length} Zeilen sind bereit. Der Punkt liegt in der Ortsmitte und ist danach je Platz auf der Karte nachzuziehen.` }));
      anlegen.disabled = bereit.length === 0;
    } catch (e) {
      fehlerEl.textContent = e.message || 'Das hat nicht geklappt.';
    } finally {
      lesen.disabled = false;
    }
  });

  anlegen.addEventListener('click', async () => {
    anlegen.disabled = true;
    anlegen.textContent = 'Wird angelegt…';
    let ok = 0;
    const schief = [];
    for (const p of bereit) {
      try {
        await daten.spotSpeichern({
          adresse: p.adresse, art: p.art, personen: p.personen,
          strom: p.strom, lat: p.lat, lon: p.lon
        });
        ok++;
      } catch (e) {
        schief.push(`${p.adresse}: ${e.message}`);
      }
    }
    meldung(`${ok} ${ok === 1 ? 'Platz' : 'Plätze'} angelegt`);
    if (schief.length) {
      fehlerEl.textContent = `${schief.length} nicht angelegt. ${schief[0]}`;
      anlegen.disabled = false;
      anlegen.textContent = 'Plätze anlegen';
      return;
    }
    zu();
    ctx.neuZeichnen();
  });

  zu = fenster({
    titel: 'Liste einlesen',
    rumpf: h('div', { class: 'block' },
      h('p', { class: 'klein gedimmt', text: 'Eine Zeile je Platz: Adresse; Art; Personen; Strom. Alles nach der Adresse ist freiwillig. Zeilen mit # werden übersprungen.' }),
      feld,
      h('div', null, lesen),
      liste,
      fehlerEl
    ),
    fuss: [anlegen]
  });
}

function kennzahl(titel, wert) {
  return h('div', { class: 'feldkarte', style: 'padding:14px' },
    h('div', { class: 'klein gedimmt', text: titel }),
    h('div', { class: 't2 zahl', text: wert })
  );
}

function platzFenster(ctx, spot) {
  const adresse = h('input', { class: 'feld', type: 'text', maxlength: '160', value: spot?.adresse || '', placeholder: 'Strasse, PLZ Ort' });
  const art = h('select', { class: 'feld' },
    ...Object.entries(SPOT_ARTEN).map(([k, t]) => h('option', { value: k, text: t, selected: spot?.art === k ? '' : null }))
  );
  const personen = h('input', { class: 'feld', type: 'number', min: '0', max: '5000', value: String(spot?.personen ?? 0) });
  const strom = h('input', { type: 'checkbox', checked: !!spot?.strom, style: 'width:22px;height:22px' });
  const kartenHalter = h('div', { class: 'mini-karte', style: 'height:220px' });
  const fehlerEl = h('p', { class: 'feld-fehler' });
  let ort = spot ? { lat: spot.lat, lon: spot.lon } : null;
  let zu;

  setTimeout(() => {
    const k = wahlKarte(kartenHalter, {
      lat: spot?.lat, lon: spot?.lon, thema: ctx.thema(),
      aufWahl: (o) => { ort = o; }
    });
    if (k) setTimeout(() => k.karte.resize(), 60);
  }, 40);

  const speichern = h('button', { class: 'knopf knopf-haupt', type: 'button', text: 'Speichern' });
  speichern.addEventListener('click', async () => {
    fehlerEl.textContent = '';
    if (!ort) { fehlerEl.textContent = 'Zuerst einen Punkt auf der Karte setzen'; return; }
    try {
      await daten.spotSpeichern({
        id: spot?.id, adresse: adresse.value, art: art.value,
        personen: personen.value, strom: strom.checked, lat: ort.lat, lon: ort.lon
      });
      meldung('Platz gespeichert');
      zu();
      ctx.neuZeichnen();
    } catch (e) { fehlerEl.textContent = e.message; }
  });

  const fuss = [speichern];
  if (spot) {
    fuss.unshift(h('button', {
      class: 'knopf knopf-rot', type: 'button', text: 'Löschen',
      onclick: async () => {
        if (!(await frage({ titel: 'Platz löschen?', text: spot.adresse, jaText: 'Löschen', gefaehrlich: true }))) return;
        try { await daten.spotEntfernen(spot.id); meldung('Gelöscht'); zu(); ctx.neuZeichnen(); }
        catch (e) { meldung(e.code === 'besetzt' ? 'Dieser Platz ist noch belegt.' : e.message, 'fehler'); }
      }
    }));
  }

  zu = fenster({
    titel: spot ? 'Platz bearbeiten' : 'Neuer Platz',
    rumpf: h('div', { class: 'block' },
      h('div', { class: 'feld-gruppe' }, h('label', { text: 'Adresse' }), adresse),
      h('div', { class: 'feld-gruppe' }, h('label', { text: 'Art' }), art),
      h('div', { class: 'feld-gruppe' }, h('label', { text: 'Personen vor Ort' }), personen),
      h('label', { style: 'display:flex;align-items:center;gap:10px;min-height:44px;cursor:pointer' },
        strom, h('span', { text: 'Strom vorhanden' })),
      h('p', { class: 'klein gedimmt', text: 'Auf die Karte tippen, um den Punkt zu setzen.' }),
      kartenHalter,
      fehlerEl
    ),
    fuss
  });
}

/* ---------- Trucks ---------- */

async function tabTrucks(ctx, rumpf) {
  const [trucks, plan] = await Promise.all([daten.trucks({ alle: true }), daten.plan()]);

  rumpf.append(
    h('div', { class: 'gitter' },
      kennzahl('Trucks', String(trucks.length)),
      kennzahl('Geprüft', String(trucks.filter((t) => t.geprueft).length)),
      kennzahl('Heute unterwegs', String(plan.length))
    )
  );

  if (!trucks.length) {
    rumpf.append(leerZustand('Noch kein Truck', 'Trucks tragen sich selbst ein.'));
    return;
  }

  const zeile = (t) => {
    const p = plan.find((x) => x.truckId === t.id);
    return reihe({
      titel: t.name,
      text: [t.kueche, p ? `${p.adresse}` : 'heute kein Standort'].filter(Boolean).join(' · '),
      marke: t.ausgeblendet
        ? h('span', { class: 'marke marke-rot', text: 'Ausgeblendet' })
        : t.geprueft ? h('span', { class: 'marke marke-blau', text: 'Geprüft' })
          : h('span', { class: 'marke', text: 'Zu prüfen' }),
      pfeil: true,
      aufKlick: () => truckFenster(ctx, t)
    });
  };

  // Neue Trucks warten auf die Freigabe und sind bis dahin unsichtbar.
  // In einer langen Liste gehen sie unter, darum stehen sie zuoberst.
  const offen = trucks.filter((t) => !t.geprueft && !t.ausgeblendet);
  if (offen.length) {
    const neueKarte = h('div', { class: 'feldkarte' });
    for (const t of offen) neueKarte.append(zeile(t));
    rumpf.append(h('div', { class: 'block', style: 'gap:8px' },
      h('h2', { class: 't3', text: `Neu, wartet auf Freigabe (${offen.length})` }),
      h('p', { class: 'klein gedimmt', text: 'Erst nach der Freigabe sehen Kunden diesen Truck.' }),
      neueKarte
    ));
  }

  const karte = h('div', { class: 'feldkarte' });
  for (const t of trucks.filter((t) => !offen.includes(t))) karte.append(zeile(t));
  rumpf.append(h('div', { class: 'block', style: 'gap:8px' },
    offen.length ? h('h2', { class: 't3', text: 'Alle anderen' }) : null,
    karte
  ));
}

function truckFenster(ctx, truck) {
  const geprueft = h('input', { type: 'checkbox', checked: !!truck.geprueft, style: 'width:22px;height:22px' });
  const ausgeblendet = h('input', { type: 'checkbox', checked: !!truck.ausgeblendet, style: 'width:22px;height:22px' });
  let zu;

  // Name und E-Mail des Inhabers stehen in truck_kontakt, nicht oeffentlich.
  const kontaktInhaber = reihe({ titel: 'Inhaber', rechts: h('span', { class: 'klein gedimmt', text: '…' }) });
  const kontaktEmail = reihe({ titel: 'E-Mail', rechts: h('span', { class: 'klein gedimmt', text: '…' }) });
  daten.truckKontakt(truck.id).then((k) => {
    kontaktInhaber.querySelector('.klein').textContent = k?.inhaberName || '-';
    const em = kontaktEmail.querySelector('.klein');
    if (k?.email) em.replaceChildren(h('a', { href: `mailto:${k.email}`, text: k.email }));
    else em.textContent = '-';
  }).catch(() => {
    kontaktInhaber.querySelector('.klein').textContent = '-';
    kontaktEmail.querySelector('.klein').textContent = '-';
  });

  const speichern = h('button', { class: 'knopf knopf-haupt', type: 'button', text: 'Speichern' });
  speichern.addEventListener('click', async () => {
    try {
      await daten.truckPruefung(truck.id, { geprueft: geprueft.checked, ausgeblendet: ausgeblendet.checked });
      meldung('Gespeichert');
      zu();
      ctx.neuZeichnen();
    } catch (e) { meldung(e.message, 'fehler'); }
  });

  zu = fenster({
    titel: truck.name,
    rumpf: h('div', { class: 'block' },
      h('p', { class: 'klein gedimmt', text: truck.beschreibung || 'Keine Beschreibung' }),
      h('div', { class: 'feldkarte' },
        reihe({ titel: 'Küche', rechts: h('span', { class: 'klein gedimmt', text: truck.kueche || '-' }) }),
        reihe({ titel: 'Telefon', rechts: h('span', { class: 'klein gedimmt', text: truck.telefon || '-' }) }),
        kontaktInhaber,
        kontaktEmail,
        reihe({ titel: 'Vorbestellung', rechts: h('span', { class: 'klein gedimmt', text: truck.vorbestellung ? 'an' : 'aus' }) })
      ),
      h('label', { style: 'display:flex;align-items:center;gap:10px;min-height:44px;cursor:pointer' },
        geprueft, h('span', { text: 'Geprüft' })),
      h('label', { style: 'display:flex;align-items:center;gap:10px;min-height:44px;cursor:pointer' },
        ausgeblendet, h('span', { text: 'Ausgeblendet' })),
      h('p', { class: 'klein gedimmt-2', text: 'Nur geprüfte und nicht ausgeblendete Trucks sind für Kunden sichtbar.' })
    ),
    fuss: [speichern]
  });
}

/* ---------- Meldungen ---------- */

async function tabMeldungen(ctx, rumpf) {
  const [reports, trucks] = await Promise.all([daten.reports(), daten.trucks({ alle: true })]);
  const offen = reports.filter((r) => !r.erledigt);
  const erledigt = reports.filter((r) => r.erledigt);

  if (!reports.length) {
    rumpf.append(leerZustand('Keine Meldungen', 'Kunden können Trucks melden. Die Meldungen erscheinen hier.'));
    return;
  }

  const bauen = (titel, liste) => {
    if (!liste.length) return;
    const karte = h('div', { class: 'feldkarte' });
    for (const r of liste) {
      const t = trucks.find((x) => x.id === r.truckId);
      karte.append(reihe({
        titel: `${t ? t.name : 'Unbekannter Truck'} · ${r.grund}`,
        text: [r.text, `${datum(r.zeit)} ${uhr(r.zeit)}`].filter(Boolean).join(' · '),
        rechts: r.erledigt ? null : h('button', {
          class: 'knopf knopf-s', type: 'button', text: 'Erledigt',
          onclick: async (e) => {
            e.stopPropagation();
            try { await daten.reportErledigt(r.id); ctx.neuZeichnen(); }
            catch (err) { meldung(err.message, 'fehler'); }
          }
        })
      }));
    }
    rumpf.append(h('div', { class: 'block', style: 'gap:8px' }, h('h2', { class: 't3', text: titel }), karte));
  };
  bauen(`Offen (${offen.length})`, offen);
  bauen('Erledigt', erledigt.slice(0, 30));
}

/* ---------- Einstellungen ---------- */

/** Was vor dem echten Start noch fehlt. Prueft den wirklichen Zustand. */
function startListe(beispiele) {
  const punkte = [
    ['Datenbank und Anmeldung', mitDatenbank,
      'Läuft gegen Supabase', 'Noch Beispiel-Daten im Browser'],
    ['Impressum', impressumVollstaendig(),
      'Angaben eingetragen', 'Angaben fehlen in app/js/konfig.js'],
    ['Betreiber-Zugang', mitDatenbank || Boolean(konfig.adminEmails.length),
      'Über die Tabelle admins', 'Keine E-Mail hinterlegt'],
    ['Eigene Adresse', location.hostname === konfig.domain,
      konfig.domain, `Läuft auf ${location.hostname || 'unbekannt'}`],
    ['Beispiel-Daten entfernt', beispiele === 0,
      'Keine Beispiele mehr', `${beispiele} Beispiel-Trucks sind noch da`]
  ];
  // Diese beiden sind freiwillig. Die App laeuft auch ohne sie.
  const freiwillig = [
    ['Meldungen', Boolean(konfig.push.vapidOeffentlich),
      'Schlüssel eingetragen', 'Ohne Schlüssel keine Push-Meldungen'],
    ['Schutz vor Missbrauch', Boolean(konfig.turnstile.sitekey),
      'Turnstile eingerichtet', 'Ohne Turnstile bremst nur die Grenze von drei Bestellungen']
  ];
  return [
    ...punkte.map(([titel, erfuellt, ja, nein]) => reihe({
      titel,
      text: erfuellt ? ja : nein,
      marke: h('span', {
        class: erfuellt ? 'marke marke-blau' : 'marke',
        text: erfuellt ? 'Erledigt' : 'Offen'
      })
    })),
    ...freiwillig.map(([titel, erfuellt, ja, nein]) => reihe({
      titel,
      text: erfuellt ? ja : nein,
      marke: h('span', {
        class: erfuellt ? 'marke marke-blau' : 'marke',
        text: erfuellt ? 'Erledigt' : 'Freiwillig'
      })
    }))
  ];
}

async function tabEinstellungen(ctx, rumpf) {
  const trucks = await daten.trucks({ alle: true });
  const beispiele = trucks.filter((t) => t.beispiel);

  rumpf.append(
    h('div', { class: 'block', style: 'gap:8px' },
      h('h2', { class: 't3', text: 'Beispiel-Daten' }),
      h('p', { class: 'gedimmt', text: beispiele.length
        ? `${beispiele.length} von ${trucks.length} Trucks sind Beispiele. Vor dem echten Start entfernen.`
        : 'Keine Beispiel-Daten vorhanden.' }),
      h('button', {
        class: 'knopf knopf-rot knopf-breit', type: 'button', disabled: !beispiele.length,
        onclick: async () => {
          if (!(await frage({
            titel: 'Beispiel-Daten entfernen?',
            text: `${beispiele.length} Trucks samt Menü und Standorten werden entfernt.`,
            jaText: 'Entfernen', gefaehrlich: true
          }))) return;
          try { await daten.beispielDatenEntfernen(); meldung('Beispiel-Daten entfernt'); ctx.neuZeichnen(); }
          catch (e) { meldung(e.message, 'fehler'); }
        }
      }, 'Beispiel-Daten entfernen')
    ),
    h('div', { class: 'trenner' }),
    h('div', { class: 'block', style: 'gap:8px' },
      h('h2', { class: 't3', text: 'Bereit für den Start' }),
      h('div', { class: 'feldkarte' }, ...startListe(beispiele.length))
    ),
    h('div', { class: 'trenner' }),
    h('button', {
      class: 'knopf knopf-rand knopf-breit', type: 'button',
      onclick: async () => { await daten.abmelden(); meldung('Abgemeldet'); ctx.router.geh('profil'); }
    }, 'Abmelden')
  );
}
