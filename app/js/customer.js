// Kundenansichten: Entdecken, Truck, Warenkorb, Verfolgen, Bestellungen, Profil.

import {
  h, $, $$, esc, chf, datum, uhr, isoTag, tagName, relativ, distanz, distanzText, gehzeit,
  istOffen, zeitAmTag, zeichen, seitenKopf, leerZustand, reihe, meldung, fenster, frage,
  ablage, begrenzen, teilen, appUrl
} from './core.js';
import { daten, mitDatenbank, STATUS_TEXT, OFFENE_STATUS, MAX_OFFEN } from './data.js';
import { pushSchalter } from './push.js';
import { installBlock } from './install.js';
import { schutzPruefen } from './schutz.js';
import { anmeldeBlock, googleKnopf } from './anmeldung.js';
import { miniKarte, routeUrl, SCHWEIZ } from './map.js';
import { konfig, impressumVollstaendig } from './konfig.js';
import { statusWechselPruefen, signalZuruecksetzen } from './signal.js';

const NAH = 25000; // bis hier gilt ein Truck als in der Nähe

/** Bild eines Gerichts, oder nichts, wenn keines hochgeladen ist. */
function gerichtFoto(p) {
  return p.foto ? h('img', { class: 'menu-foto', src: p.foto, alt: '' }) : null;
}

/* ---------- Warenkorb ---------- */

export const korb = {
  lies() {
    const k = ablage.lies('korb');
    if (!k || !k.truckId || !Array.isArray(k.posten) || !k.posten.length) return null;
    if (k.tag !== isoTag()) { ablage.weg('korb'); return null; }
    return k;
  },
  setze(truckId, posten) {
    const sauber = posten.filter((p) => p.menge > 0);
    if (!sauber.length) { ablage.weg('korb'); return null; }
    const k = { truckId, tag: isoTag(), posten: sauber };
    ablage.schreib('korb', k);
    return k;
  },
  leeren() { ablage.weg('korb'); },
  anzahl() {
    const k = korb.lies();
    return k ? k.posten.reduce((s, p) => s + p.menge, 0) : 0;
  }
};

/* ---------- Gemerkte Trucks ---------- */

export const merk = {
  liste() {
    const l = ablage.lies('merk', []);
    return Array.isArray(l) ? l : [];
  },
  hat(id) { return merk.liste().includes(id); },
  um(id) {
    const l = merk.liste();
    const neu = l.includes(id) ? l.filter((x) => x !== id) : [...l, id];
    ablage.schreib('merk', neu);
    return neu.includes(id);
  }
};

/* ---------- Entdecken ---------- */

// Suche und Filter ueberleben das Neuzeichnen, etwa wenn ein Live-Update
// kommt. Sonst waere der Text nach jeder Aenderung wieder weg.
const filter = { text: '', nurOffen: false, kueche: '' };

// Auf dem Desktop steht die Suche in der Leiste oben, nicht in der Liste.
// Sie schreibt in denselben Filter und zeichnet die Liste neu.
let listeNeu = null;
export function suchText() { return filter.text; }
export function sucheSetzen(text) {
  filter.text = String(text || '');
  if (listeNeu) listeNeu();
}


export async function ansichtEntdecken(ctx) {
  const { zustand, router } = ctx;
  const tag = isoTag();
  const morgenTag = isoTag(new Date(Date.now() + 86400000));
  // Wer abends schaut, will wissen, wer morgen kommt. Die Trucks tragen
  // das im Portal schon ein, nur sah es bisher niemand.
  const [eintraege, morgenRoh] = await Promise.all([
    daten.entdecken(tag),
    daten.entdecken(morgenTag)
  ]);
  const ort = zustand.get().ort;

  const mitWeg = eintraege.map((e) => ({
    ...e,
    meter: ort && e.plan ? distanz(ort, { lat: e.plan.lat, lon: e.plan.lon }) : null
  }));

  // Offene zuerst, dann nach Nähe, dann nach Name.
  mitWeg.sort((a, b) => {
    if (a.offen !== b.offen) return a.offen ? -1 : 1;
    if (a.meter !== null && b.meter !== null) return a.meter - b.meter;
    if (a.meter !== null) return -1;
    if (b.meter !== null) return 1;
    return a.truck.name.localeCompare(b.truck.name, 'de-CH');
  });

  const mitStandort = mitWeg.filter((e) => e.plan);

  const morgen = morgenRoh
    .filter((e) => e.plan)
    .map((e) => ({
      ...e,
      meter: ort && e.plan ? distanz(ort, { lat: e.plan.lat, lon: e.plan.lon }) : null
    }))
    .sort((a, b) => (a.plan.von || '').localeCompare(b.plan.von || '')
      || a.truck.name.localeCompare(b.truck.name, 'de-CH'));

  const wurzel = h('div', { class: 'block' });

  listeNeu = null;
  if (!mitStandort.length) {
    wurzel.append(leerZustand(
      'Heute steht kein Wägeli',
      morgen.length
        ? 'Für heute hat sich kein Wägeli eingetragen. Morgen sind wieder welche unterwegs.'
        : 'Für heute hat sich kein Wägeli eingetragen. Morgen wieder vorbeischauen.',
      // Steht heute und morgen keiner da, ist das der wichtigste Weg auf
      // der Seite: Trucks gewinnen. Dann ist der Knopf der Hauptknopf.
      h('button', {
        class: `knopf ${morgen.length ? 'knopf-rand' : 'knopf-haupt'}`, type: 'button',
        onclick: () => ctx.router.geh('portal')
      }, 'Ich habe einen Foodtruck')
    ));
    if (morgen.length) {
      wurzel.append(h('div', { class: 'block', style: 'gap:4px;margin:20px 0 10px' },
        h('h2', { class: 't3', text: 'Morgen unterwegs' })));
      wurzel.append(truckListe(morgen, ctx, { morgen: true }));
    }
    korbBalken(wurzel, router);
    return {
      art: 'entdecken', titel: 'Truckify', el: wurzel, kartenPunkte: []
    };
  }

  const kuechen = [...new Set(mitStandort.map((e) => e.truck.kueche).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, 'de-CH'));
  if (filter.kueche && !kuechen.includes(filter.kueche)) filter.kueche = '';

  const passtOhneOffen = (e) => {
    if (filter.kueche && e.truck.kueche !== filter.kueche) return false;
    const t = filter.text.trim().toLowerCase();
    if (!t) return true;
    const heu = [e.truck.name, e.truck.kueche, ...e.menuVorschau.map((m) => m.name)]
      .join(' ').toLowerCase();
    return t.split(/\s+/).every((w) => heu.includes(w));
  };

  const passt = (e) => {
    if (filter.nurOffen && !e.offen) return false;
    return passtOhneOffen(e);
  };

  const titelZeile = h('h2', { class: 't2', text: ort ? 'In der Nähe' : 'Heute unterwegs' });
  const zaehler = h('p', { class: 'klein gedimmt' });
  const listeHalter = h('div', { class: 'block', style: 'gap:0' });

  // Suche erst, wenn es genug Trucks gibt. Bei dreien waere sie nur Ballast.
  // Die Filterzeile steht immer, denn der Standort gehoert hinein.
  const suchbar = mitStandort.length >= 6 && zustand.get().art !== 'desktop';
  const feld = h('input', {
    class: 'feld', type: 'search', value: filter.text,
    placeholder: 'Wägeli, Küche oder Gericht', autocomplete: 'off',
    'aria-label': 'Wägeli durchsuchen'
  });
  const chips = h('div', { class: 'chips' });

  const chip = (text, aktiv, aufKlick) => h('button', {
    class: `chip${aktiv ? ' chip-an' : ''}`, type: 'button',
    'aria-pressed': aktiv ? 'true' : 'false', onclick: aufKlick
  }, text);

  // Der Standort steht zuvorderst: ohne ihn stimmt keine Reihenfolge.
  const standortChip = () => {
    const el = chip(ort ? ort.name || 'Mein Standort' : 'In der Nähe', !!ort,
      () => standortFenster(ctx));
    el.prepend(zeichen('standort', 15));
    el.classList.add('chip-bild');
    el.setAttribute('aria-pressed', 'false');
    return el;
  };

  const chipsZeichnen = () => {
    chips.replaceChildren(
      standortChip(),
      chip('Jetzt offen', filter.nurOffen, () => {
        filter.nurOffen = !filter.nurOffen; chipsZeichnen(); zeichneListe();
      }),
      ...kuechen.map((k) => chip(k, filter.kueche === k, () => {
        filter.kueche = filter.kueche === k ? '' : k; chipsZeichnen(); zeichneListe();
      }))
    );
    randSetzen();
  };

  // Weicher Rand dort, wo seitwaerts noch Filter stehen. Ohne ihn sieht ein
  // angeschnittener Filter am Rand nach einem Fehler aus statt nach "weiter".
  const randSetzen = () => {
    const links = chips.scrollLeft > 2;
    const rechts = chips.scrollLeft + chips.clientWidth < chips.scrollWidth - 2;
    chips.dataset.rand = links && rechts ? 'beide' : links ? 'links' : rechts ? 'rechts' : 'nein';
  };
  chips.addEventListener('scroll', randSetzen, { passive: true });

  const abschnitt = (titel, text) => h('div', { class: 'block', style: 'gap:4px;margin:20px 0 10px' },
    h('h2', { class: 't3', text: titel }),
    text ? h('p', { class: 'klein gedimmt', text }) : null
  );

  function zeichneListe() {
    const sichtbar = mitStandort.filter(passt);
    const gem = sichtbar.filter((e) => merk.hat(e.truck.id));
    const andere = sichtbar.filter((e) => !merk.hat(e.truck.id));
    const nah = ort ? andere.filter((e) => e.meter !== null && e.meter <= NAH) : andere;
    const weit = ort ? andere.filter((e) => e.meter === null || e.meter > NAH) : [];
    const offenAnzahl = sichtbar.filter((e) => e.offen).length;

    // Ist gerade keiner offen, will man wissen, ab wann wieder. Ohne das
    // steht man am Abend vor einer Liste und weiss nicht, warum.
    const jetzt = new Date().toTimeString().slice(0, 5);
    const spaeter = sichtbar
      .map((e) => e.plan?.von)
      .filter((v) => v && v > jetzt)
      .sort();
    zaehler.replaceChildren(document.createTextNode(
      `${sichtbar.length} Wägeli` +
      (offenAnzahl ? ` · ${offenAnzahl} jetzt offen`
        : spaeter.length ? ` · offen ab ${spaeter[0]}`
          : ' · heute niemand mehr offen')
    ));

    listeHalter.replaceChildren();
    if (!sichtbar.length) {
      listeHalter.append(leerZustand(
        'Nichts gefunden',
        'Andere Suche versuchen oder die Filter zurücksetzen.',
        h('button', {
          class: 'knopf knopf-rand', type: 'button',
          onclick: () => {
            filter.text = ''; filter.nurOffen = false; filter.kueche = '';
            feld.value = ''; ctx.sucheGeleert?.(); chipsZeichnen(); zeichneListe();
          }
        }, 'Filter zurücksetzen')
      ));
    } else {
      if (gem.length) {
        listeHalter.append(abschnitt('Gemerkt'));
        listeHalter.append(truckListe(gem, ctx));
        if (nah.length) listeHalter.append(abschnitt(ort ? 'In der Nähe' : 'Alle heute'));
      }
      listeHalter.append(truckListe(nah, ctx));
      if (weit.length) {
        listeHalter.append(abschnitt('Weiter weg', `mehr als ${Math.round(NAH / 1000)} km entfernt`));
        listeHalter.append(truckListe(weit, ctx));
      }
    }

    // Wer am Abend schaut, sieht sonst nur eine leere Liste. Morgen steht
    // schon fest, der Truck hat es im Portal eingetragen.
    const morgenSichtbar = morgen.filter(passtOhneOffen);
    if (morgenSichtbar.length) {
      listeHalter.append(abschnitt('Morgen unterwegs', 'Bestellen geht am Tag selbst'));
      listeHalter.append(truckListe(morgenSichtbar, ctx, { morgen: true }));
    }

    // Die Karte zeigt genau das, was in der Liste steht.
    ctx.kartePunkte?.(sichtbar.map(kartenPunkt));
  }

  feld.addEventListener('input', () => { filter.text = feld.value; zeichneListe(); });
  listeNeu = () => { feld.value = filter.text; zeichneListe(); };
  // Auf dem Handy liegt das Blatt in der Mitte und scrollt nicht. Wer sucht,
  // will die ganze Liste sehen, also geht es beim Antippen ganz hoch.
  feld.addEventListener('focus', () => ctx.blattGross?.());

  wurzel.append(h('div', { class: 'block', style: 'gap:4px' }, titelZeile, zaehler));
  if (suchbar) {
    wurzel.append(h('div', { class: 'such-zeile' }, h('span', { class: 'such-bild' }, zeichen('suchen', 17)), feld));
  }
  wurzel.append(chips);
  chipsZeichnen();
  requestAnimationFrame(randSetzen);
  wurzel.append(listeHalter);
  zeichneListe();

  korbBalken(wurzel, router);

  return {
    art: 'entdecken',
    titel: 'Truckify',
    el: wurzel,
    kartenPunkte: mitStandort.filter(passt).map(kartenPunkt)
  };
}

/**
 * Nur der Ort aus einer Adresse: "Baustelle Zug Nord, Industriestrasse 14,
 * 6300 Zug" wird zu "Zug". In der Liste zaehlt, in welcher Gemeinde ein
 * Truck steht, die Strasse steht auf seiner Seite.
 */
function ortKurz(adresse) {
  if (!adresse) return null;
  const teil = String(adresse).split(',').map((t) => t.trim()).filter(Boolean).pop();
  if (!teil) return null;
  return teil.replace(/^\d{4}\s+/, '') || null;
}

/** Namen der Zahlungsarten, wie sie der Kunde lesen soll. */
const ZAHLUNG_NAMEN = { bar: 'Bargeld', twint: 'Twint', karte: 'Karte' };

/** "morgen" wird zu "Morgen", damit es am Zeilenanfang stehen kann. */
function grossAnfang(text) {
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : text;
}

/** Merken und Teilen auf der Truck-Seite. */
function truckKnoepfe(truck) {
  const url = appUrl(`truck/${truck.id}`);
  const merken = h('button', { class: 'knopf knopf-rand', type: 'button' });
  const zeichneMerken = () => {
    const an = merk.hat(truck.id);
    merken.replaceChildren(document.createTextNode(an ? 'Gemerkt' : 'Merken'));
    merken.setAttribute('aria-pressed', an ? 'true' : 'false');
    merken.classList.toggle('knopf-an', an);
  };
  merken.addEventListener('click', () => {
    const an = merk.um(truck.id);
    zeichneMerken();
    meldung(an ? 'Gemerkt' : 'Nicht mehr gemerkt');
  });
  zeichneMerken();

  return h('div', { class: 'knopf-paar', style: 'margin-top:4px' },
    merken,
    h('button', {
      class: 'knopf knopf-rand', type: 'button',
      onclick: () => teilen({
        titel: truck.name,
        text: `${truck.name} auf Truckify`,
        url
      })
    }, 'Teilen')
  );
}

/** Balken unten, solange etwas im Warenkorb liegt. */
function korbBalken(wurzel, router) {
  if (!korb.lies()) return;
  wurzel.append(h('div', { style: 'height:4px' }));
  wurzel.append(
    h('div', { class: 'korb-balken' },
      h('button', {
        class: 'knopf knopf-haupt', type: 'button',
        onclick: () => router.geh('warenkorb')
      }, `Warenkorb ansehen (${korb.anzahl()})`)
    )
  );
}

function kartenPunkt(e) {
  return {
    id: e.truck.id, lat: e.plan.lat, lon: e.plan.lon,
    name: e.truck.name, foto: e.truck.foto, offen: e.offen
  };
}

function truckListe(eintraege, ctx, wahl = {}) {
  // Auf dem Desktop ist Platz fuer Kacheln wie bei bekannten Liefer-Apps:
  // gross, zwei nebeneinander, oben das Bild. Auf dem Handy bleibt die Zeile.
  if (ctx.zustand.get().art === 'desktop') {
    const gitter = h('div', { class: 'kachel-gitter' });
    for (const e of eintraege) gitter.append(truckKachel(e, ctx, wahl));
    return gitter;
  }
  const liste = h('div', { class: 'truck-liste' });
  for (const e of eintraege) liste.append(truckReihe(e, ctx, wahl));
  return liste;
}

function truckKachel(e, ctx, { morgen = false } = {}) {
  const { truck, plan, offen, meter, menuVorschau, abPreis } = e;

  // Ohne Foto zeigt die Flaeche, was es heute gibt, mit Preisen. Das sagt
  // mehr als ein Platzhalter und ist echte Information.
  // Zuerst das Foto des Trucks, sonst das erste Foto eines Gerichts von heute.
  const foto = truck.foto || menuVorschau.find((m) => m.foto)?.foto || null;
  const bild = foto
    ? h('div', { class: 'kachel-bild' },
      h('img', { src: foto, alt: '', loading: 'lazy', decoding: 'async' }))
    : h('div', { class: 'kachel-bild kachel-menu' },
      menuVorschau.length
        ? menuVorschau.map((m) => h('div', { class: 'kachel-gericht' },
          h('span', { class: 'kappen', text: m.name }),
          typeof m.preis === 'number' ? h('span', { class: 'zahl', text: chf(m.preis) }) : null))
        : h('p', { class: 'gedimmt-2', text: morgen ? 'Menü noch offen' : 'Kein Tagesmenü eingetragen' }));

  const zustandText = morgen
    ? (plan ? `Morgen ${plan.von} bis ${plan.bis}` : 'Morgen unterwegs')
    : plan?.ausverkauft ? 'Ausverkauft'
      : offen ? `Offen bis ${plan.bis}`
        : plan ? `${plan.von} bis ${plan.bis}` : 'Heute geschlossen';
  const rest = [
    truck.kueche,
    ortKurz(plan?.adresse),
    meter !== null ? distanzText(meter) : null,
    abPreis !== null && foto ? `ab ${chf(abPreis)}` : null
  ].filter(Boolean);

  return h('button', {
    class: `kachel${morgen ? ' kachel-morgen' : ''}`, type: 'button',
    'aria-current': !morgen && ctx.zustand.get().gewaehlt === truck.id ? 'true' : null,
    dataset: { truck: truck.id },
    onclick: () => ctx.router.geh(`truck/${truck.id}`),
    onmouseenter: () => ctx.karteWaehlen?.(truck.id),
    onmouseleave: () => ctx.karteWaehlen?.(null)
  },
    bild,
    h('div', { class: 'kachel-text' },
      h('span', { class: 'truck-name kappen', text: truck.name }),
      h('div', { class: 'truck-zeile' },
        h('span', {
          class: !morgen && offen && !plan?.ausverkauft ? 'kachel-offen'
            : plan?.ausverkauft && !morgen ? 'kachel-aus' : null,
          text: zustandText
        }),
        rest.map((t) => [h('span', { class: 'trenn', text: '·' }), h('span', { text: t })])
      )
    )
  );
}

function truckReihe(e, ctx, { morgen = false } = {}) {
  const { truck, plan, offen, meter, menuVorschau, abPreis } = e;
  const bis = plan ? `bis ${plan.bis}` : '';
  const stueck = [
    truck.kueche,
    meter !== null ? distanzText(meter) : null,
    ortKurz(plan?.adresse)
  ].filter(Boolean);

  return h('button', {
    class: `truck-reihe${morgen ? ' truck-reihe-morgen' : ''}`, type: 'button',
    'aria-current': !morgen && ctx.zustand.get().gewaehlt === truck.id ? 'true' : null,
    dataset: { truck: truck.id },
    onclick: () => ctx.router.geh(`truck/${truck.id}`),
    onmouseenter: () => ctx.karteWaehlen?.(truck.id),
    onmouseleave: () => ctx.karteWaehlen?.(null)
  },
    // Ohne Foto steht hier nichts. Ein graues Kaestchen als Ersatz sieht
    // nach einem Fehler aus und sagt ueber den Truck nichts.
    truck.foto
      ? h('div', { class: 'truck-foto' },
        h('img', { src: truck.foto, alt: '', loading: 'lazy', decoding: 'async' }))
      : null,
    h('div', { class: 'truck-text' },
      h('div', { class: 'truck-kopf' },
        h('span', { class: 'truck-name kappen', text: truck.name })
      ),
      h('div', { class: 'truck-zeile' },
        stueck.map((s, i) => [i ? h('span', { class: 'trenn', text: '·' }) : null, h('span', { text: s })])
      ),
      menuVorschau.length
        ? h('div', { class: 'truck-menu kappen', text: menuVorschau.map((m) => m.name).join(', ') })
        : h('div', { class: 'truck-menu gedimmt-2', text: morgen ? 'Menü noch offen' : 'Kein Tagesmenü eingetragen' }),
      h('div', { class: 'truck-marken' },
        morgen
          ? h('span', { class: 'marke' }, plan ? `Morgen ${plan.von} bis ${plan.bis}` : 'Morgen unterwegs')
          : offen
            ? h('span', { class: 'marke marke-offen' }, h('span', { class: 'punkt' }), `Offen ${bis}`)
            : h('span', { class: 'marke' }, plan ? `${plan.von} bis ${plan.bis}` : 'Heute geschlossen'),
        !morgen && plan?.ausverkauft ? h('span', { class: 'marke marke-rot', text: 'Ausverkauft' }) : null,
        abPreis !== null ? h('span', { class: 'marke', text: `ab ${chf(abPreis)}` }) : null
      )
    )
  );
}

/* ---------- Standort ---------- */

export function standortFenster(ctx) {
  const { zustand } = ctx;
  const treffer = h('div', { class: 'feldkarte', style: 'margin-top:10px' });
  const hinweis = h('p', { class: 'klein gedimmt', style: 'margin-top:8px' });

  const feld = h('input', {
    class: 'feld', type: 'search', placeholder: 'Ort oder Postleitzahl', autocomplete: 'off',
    'aria-label': 'Ort suchen'
  });

  let zu;
  const waehlen = (ort) => {
    zustand.setze({ ort });
    ablage.schreib('ort', ort);
    meldung(`Standort: ${ort.name}`);
    zu();
    ctx.neuZeichnen();
    ctx.karteFliegen?.(ort);
  };

  let lauf = 0;
  const suchen = async () => {
    const eigene = ++lauf;
    const text = feld.value.trim();
    treffer.replaceChildren();
    hinweis.textContent = '';
    if (text.length < 2) return;
    try {
      const orte = await daten.orteSuchen(text);
      if (eigene !== lauf) return;
      if (!orte.length) { hinweis.textContent = 'Kein Ort gefunden.'; return; }
      for (const o of orte) {
        treffer.append(reihe({
          titel: o.name,
          text: `${o.plz} ${o.kt}`,
          pfeil: true,
          aufKlick: () => waehlen({ lat: o.lat, lon: o.lon, name: `${o.name} ${o.kt}`, quelle: 'ort' })
        }));
      }
    } catch {
      if (eigene === lauf) hinweis.textContent = 'Die Ortsliste konnte nicht geladen werden.';
    }
  };
  feld.addEventListener('input', suchen);

  const gpsKnopf = h('button', { class: 'knopf knopf-haupt knopf-breit', type: 'button' },
    zeichen('standort'), 'Mein Standort verwenden');

  gpsKnopf.addEventListener('click', async () => {
    gpsKnopf.disabled = true;
    gpsKnopf.textContent = 'Standort wird gesucht ...';
    try {
      const ort = await gpsHolen();
      waehlen({ ...ort, name: 'Mein Standort', quelle: 'gps' });
    } catch (e) {
      gpsKnopf.disabled = false;
      gpsKnopf.replaceChildren(zeichen('standort'), document.createTextNode('Nochmals versuchen'));
      hinweis.textContent = e.message;
    }
  });

  const karteKnopf = h('button', {
    class: 'knopf knopf-rand knopf-breit', type: 'button',
    onclick: () => {
      zu();
      ctx.ortAufKarteWaehlen?.();
      meldung('Auf die Karte tippen, um den Ort zu setzen');
    }
  }, zeichen('karte'), 'Auf der Karte wählen');

  zu = fenster({
    titel: 'Standort',
    rumpf: h('div', { class: 'block' },
      gpsKnopf,
      ctx.art === 'desktop' || ctx.art === 'handy' ? karteKnopf : null,
      h('div', { class: 'trenner', style: 'margin:4px 0' }),
      feld,
      treffer,
      hinweis
    )
  });
  setTimeout(() => feld.focus(), 60);
}

export function gpsHolen() {
  return new Promise((loese, brich) => {
    if (!navigator.geolocation) {
      brich(new Error('Dieses Gerät kennt keinen Standort. Ort von Hand suchen.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const ort = { lat: p.coords.latitude, lon: p.coords.longitude };
        // Ohne GPS ortet ein Browser ueber die Internet-Adresse, und die
        // zeigt oft auf ein Rechenzentrum im Ausland. Einen Punkt dort
        // stillschweigend zu setzen waere eine Falschauskunft.
        if (ort.lat < 45.5 || ort.lat > 48 || ort.lon < 5.5 || ort.lon > 11) {
          brich(new Error('Der gemeldete Standort liegt ausserhalb der Schweiz. Ort von Hand suchen.'));
          return;
        }
        loese(ort);
      },
      (f) => {
        const texte = {
          1: 'Der Standort ist gesperrt. Ort von Hand suchen oder in den Einstellungen erlauben.',
          2: 'Der Standort ist nicht verfügbar. Ort von Hand suchen.',
          3: 'Die Suche nach dem Standort hat zu lange gedauert.'
        };
        brich(new Error(texte[f.code] || 'Der Standort konnte nicht ermittelt werden.'));
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  });
}

/* ---------- Truck-Seite ---------- */

export async function ansichtTruck(ctx, truckId) {
  const { zustand, router } = ctx;
  const tag = isoTag();
  let truck;
  try { truck = await daten.truck(truckId); }
  catch { return fehlerAnsicht(ctx, 'Wägeli nicht gefunden', 'Dieses Wägeli steht nicht mehr zur Verfügung.'); }
  if (truck.ausgeblendet || !truck.geprueft) {
    return fehlerAnsicht(ctx, 'Wägeli nicht verfügbar', 'Dieses Wägeli ist zurzeit nicht sichtbar.');
  }

  const [plaene, posten, bewertungen] = await Promise.all([
    daten.planFuerTruck(truckId),
    daten.tagesmenu(truckId, tag),
    daten.reviews(truckId)
  ]);
  const plan = plaene.find((p) => p.tag === tag) || null;
  const naechster = plaene.filter((p) => p.tag > tag).sort((a, b) => a.tag.localeCompare(b.tag))[0] || null;
  const offen = istOffen(plan);
  const ort = zustand.get().ort;
  const meter = ort && plan ? distanz(ort, { lat: plan.lat, lon: plan.lon }) : null;

  // Warenkorb nur für diesen Truck
  const bestehend = korb.lies();
  const mengen = new Map(
    bestehend && bestehend.truckId === truckId ? bestehend.posten.map((p) => [p.menuPostenId, p.menge]) : []
  );

  const wurzel = h('div', { class: 'block' });
  let balkenAmEnde = null;

  // Foto, wenn es eines gibt. Sonst faengt die Seite mit dem Namen an.
  if (truck.foto) {
    wurzel.append(
      h('div', { class: 'held' },
        h('img', { class: 'held-foto', src: truck.foto, alt: `Foto von ${truck.name}` })
      )
    );
  }

  // Kopf
  wurzel.append(
    h('div', { class: 'block', style: 'gap:6px' },
      h('h1', { class: 't1', text: truck.name }),
      h('div', { class: 'truck-zeile' },
        [truck.kueche, meter !== null ? distanzText(meter) : null, ortKurz(plan?.adresse),
          bewertungText(bewertungen)]
          .filter(Boolean)
          .map((s, i) => [i ? h('span', { class: 'trenn', text: '·' }) : null, h('span', { text: s })])
      ),
      h('div', { class: 'truck-marken' },
        offen
          ? h('span', { class: 'marke marke-offen' }, h('span', { class: 'punkt' }), `Offen bis ${plan.bis}`)
          : h('span', { class: 'marke', text: plan ? `Heute ${plan.von} bis ${plan.bis}` : 'Heute geschlossen' }),
        plan?.ausverkauft ? h('span', { class: 'marke marke-rot', text: 'Ausverkauft' }) : null,
        !truck.vorbestellung ? h('span', { class: 'marke', text: 'Keine Vorbestellung' }) : null
      ),
      truck.beschreibung ? h('p', { class: 'gedimmt', text: truck.beschreibung }) : null
    )
  );

  // Standort. Steht auf der Seite erst nach dem Menu: zuerst will man
  // wissen, was es gibt, dann wo man es holt.
  const standortHalter = h('div', { class: 'block', style: 'gap:0' });
  if (plan) {
    // Auf dem Desktop liegt die grosse Karte hinter dem Panel und zeigt
    // denselben Punkt. Eine zweite Karte daneben waere doppelt.
    const eigeneKarte = document.body.dataset.art === 'handy';
    const kartenHalter = eigeneKarte ? h('div', { class: 'mini-karte' }) : null;
    standortHalter.append(
      h('div', { class: 'block', style: 'gap:8px' },
        h('h2', { class: 't3', text: 'Standort heute' }),
        kartenHalter,
        h('div', { class: 'feldkarte' },
          reihe({
            titel: plan.adresse,
            text: [gehzeit(meter), `${plan.von} bis ${plan.bis}`].filter(Boolean).join(' · ')
          })
        ),
        h('a', {
          class: 'knopf knopf-rand knopf-breit',
          href: routeUrl({ lat: plan.lat, lon: plan.lon, adresse: plan.adresse }),
          target: '_blank', rel: 'noopener noreferrer'
        }, zeichen('karte'), 'Route anzeigen'),
        // Wo der Truck als Naechstes steht. Wer heute nicht hinkommt,
        // plant damit den naechsten Tag.
        naechster
          ? h('div', { class: 'feldkarte' },
            reihe({
              titel: `${grossAnfang(tagName(naechster.tag))} hier`,
              text: `${naechster.adresse} · ${naechster.von} bis ${naechster.bis}`
            })
          )
          : null
      )
    );
    if (kartenHalter) {
      ctx.nachAnzeige(() => miniKarte(kartenHalter, {
        lat: plan.lat, lon: plan.lon, thema: ctx.thema(), foto: truck.foto
      }));
    }
  } else if (naechster) {
    standortHalter.append(h('div', { class: 'feldkarte' },
      reihe({ titel: `Nächster Standort ${tagName(naechster.tag)}`, text: `${naechster.adresse} · ${naechster.von} bis ${naechster.bis}` })
    ));
  }

  // Tagesmenü
  const menuBlock = h('div', { class: 'block', style: 'gap:8px' },
    h('h2', { class: 't3', text: `Tagesmenü ${tagName(tag)}` })
  );
  if (!posten.length) {
    menuBlock.append(h('p', { class: 'gedimmt', text: 'Für heute ist kein Menü eingetragen.' }));
  } else {
    const liste = h('div');
    const balken = h('div', { class: 'korb-balken', hidden: true });

    const neuRechnen = () => {
      const zeilen = [...mengen.entries()]
        .filter(([, m]) => m > 0)
        .map(([menuPostenId, menge]) => ({ menuPostenId, menge }));
      const total = zeilen.reduce((s, z) => {
        const p = posten.find((x) => x.id === z.menuPostenId);
        return s + (p ? p.preis * z.menge : 0);
      }, 0);
      const stueck = zeilen.reduce((s, z) => s + z.menge, 0);
      if (!zeilen.length) {
        korb.leeren();
        balken.hidden = true;
        ctx.korbGeaendert?.();
        return;
      }
      korb.setze(truckId, zeilen);
      balken.hidden = false;
      balken.replaceChildren(
        h('button', {
          class: 'knopf knopf-haupt korb-knopf', type: 'button',
          'aria-label': `Warenkorb ansehen, ${stueck} Stück, ${chf(total)}`,
          onclick: () => ctx.router.geh('warenkorb')
        },
          h('span', { class: 'korb-knopf-zahl zahl', text: String(stueck) }),
          h('span', { text: 'Warenkorb ansehen' }),
          h('span', { class: 'zahl', text: chf(total) })
        )
      );
      ctx.korbGeaendert?.();
    };

    const kannBestellen = truck.vorbestellung && offen && !plan.ausverkauft;

    for (const p of posten) {
      const anzahlEl = h('span', { class: 'anzahl zahl', text: String(mengen.get(p.id) || 0) });
      const minus = h('button', { type: 'button', 'aria-label': `${p.name}: eins weniger`, text: '−' });
      const plus = h('button', { type: 'button', 'aria-label': `${p.name}: eins mehr`, text: '+' });
      const setzen = (n) => {
        const neu = Math.max(0, Math.min(20, n));
        if (neu === 0) mengen.delete(p.id); else mengen.set(p.id, neu);
        anzahlEl.textContent = String(neu);
        minus.disabled = neu === 0;
        plus.disabled = neu >= 20;
        wahl.classList.toggle('mengen-leer', neu === 0);
        neuRechnen();
      };
      // Bei null steht nur das Plus da, wie man es vom Bestellen kennt.
      // Minus und Zahl kommen erst, wenn etwas im Korb liegt.
      const wahl = h('div', { class: `mengen${mengen.get(p.id) > 0 ? '' : ' mengen-leer'}` }, minus, anzahlEl, plus);
      minus.addEventListener('click', () => setzen((mengen.get(p.id) || 0) - 1));
      plus.addEventListener('click', () => setzen((mengen.get(p.id) || 0) + 1));
      minus.disabled = !(mengen.get(p.id) > 0);

      liste.append(
        h('div', { class: `menu-posten${p.verfuegbar ? '' : ' menu-posten-aus'}` },
          gerichtFoto(p),
          h('div', { class: 'menu-posten-text' },
            h('div', { style: 'font-weight:560' }, p.name),
            p.beschreibung ? h('div', { class: 'klein gedimmt', text: p.beschreibung }) : null,
            h('div', { class: 'klein zahl', text: p.verfuegbar ? chf(p.preis) : `${chf(p.preis)} · heute aus` })
          ),
          p.verfuegbar && kannBestellen
            ? wahl
            : null
        )
      );
    }
    menuBlock.append(liste);

    if (!truck.vorbestellung) {
      menuBlock.append(hinweisKasten('Dieses Wägeli nimmt keine Vorbestellungen. Vor Ort bestellen.',
        truck.telefon ? { text: 'Anrufen', href: `tel:${truck.telefon.replace(/\s/g, '')}` } : null));
    } else if (plan?.ausverkauft) {
      menuBlock.append(hinweisKasten('Dieses Wägeli ist für heute ausverkauft.'));
    } else if (!offen) {
      menuBlock.append(hinweisKasten(plan
        ? `Vorbestellen ist von ${plan.von} bis ${plan.bis} möglich.`
        : 'Dieses Wägeli steht heute nirgends.'));
    }
    // Der Balken kommt ans Ende der Seite. Mit position sticky bleibt er so
    // immer unten am Bildschirm, statt mitten im Inhalt zu schweben.
    balkenAmEnde = balken;
    neuRechnen();
  }
  wurzel.append(menuBlock);
  wurzel.append(standortHalter);

  // Angaben
  const angaben = h('div', { class: 'feldkarte' });
  if (truck.zahlung?.length) {
    angaben.append(reihe({ titel: 'Zahlung vor Ort', text: truck.zahlung.map((z) => ZAHLUNG_NAMEN[z] || z).join(', ') }));
  }
  if (truck.telefon) {
    angaben.append(h('a', { class: 'reihe', href: `tel:${truck.telefon.replace(/\s/g, '')}`, style: 'color:inherit' },
      h('div', { class: 'reihe-inhalt' },
        h('div', { style: 'font-weight:560', text: 'Telefon' }),
        h('div', { class: 'klein gedimmt', text: truck.telefon })
      ),
      h('span', { class: 'reihe-pfeil' }, zeichen('telefon'))
    ));
  }
  angaben.append(reihe({
    titel: 'Dieses Wägeli melden',
    text: 'Falsche Angaben, Hygiene oder etwas anderes',
    pfeil: true,
    aufKlick: () => meldeFenster(truckId)
  }));
  wurzel.append(h('div', { class: 'block', style: 'gap:8px' }, h('h2', { class: 't3', text: 'Angaben' }), angaben));

  // Bewertungen
  wurzel.append(await bewertungsBlock(ctx, truck, bewertungen));

  // Merken und Teilen zuletzt: wer die Seite oeffnet, will zuerst wissen,
  // was es gibt und wo der Truck steht.
  wurzel.append(truckKnoepfe(truck));
  if (balkenAmEnde) wurzel.append(balkenAmEnde);

  return {
    art: 'seite',
    titel: truck.name,
    zurueck: true,
    el: wurzel,
    gewaehlt: truckId,
    // Wer die Seite direkt oeffnet, etwa ueber einen geteilten Link, sieht
    // sonst eine Karte ohne den Truck. Darum steht er immer darauf.
    kartenPunkte: plan ? [{
      id: truck.id, lat: plan.lat, lon: plan.lon, name: truck.name, foto: truck.foto, offen
    }] : null,
    kartenFokus: plan ? { lat: plan.lat, lon: plan.lon } : null
  };
}

function hinweisKasten(text, aktion) {
  return h('div', {
    class: 'feldkarte', style: 'padding:14px'
  },
    h('p', { class: 'klein gedimmt', text }),
    aktion ? h('a', { class: 'knopf knopf-rand knopf-s', href: aktion.href, style: 'margin-top:10px' }, aktion.text) : null
  );
}

function bewertungText(bewertungen) {
  if (!bewertungen.length) return null;
  const m = bewertungen.reduce((s, r) => s + r.sterne, 0) / bewertungen.length;
  return `${m.toFixed(1)} von 5 (${bewertungen.length})`;
}

async function bewertungsBlock(ctx, truck, bewertungen) {
  const meine = (await daten.meineBestellungen()).filter((b) => b.truckId === truck.id && b.status === 'abgeholt');
  const block = h('div', { class: 'block', style: 'gap:8px' }, h('h2', { class: 't3', text: 'Bewertungen' }));
  if (!bewertungen.length) {
    block.append(h('p', { class: 'gedimmt', text: 'Noch keine Bewertung.' }));
  } else {
    const karte = h('div', { class: 'feldkarte' });
    for (const r of bewertungen.slice(0, 10)) {
      karte.append(reihe({
        titel: `${r.sterne} von 5`,
        text: r.text || datum(r.zeit),
        rechts: h('span', { class: 'klein gedimmt-2', text: datum(r.zeit) })
      }));
    }
    block.append(karte);
  }
  if (meine.length) {
    block.append(h('button', {
      class: 'knopf knopf-rand knopf-breit', type: 'button',
      onclick: () => bewertenFenster(ctx, truck.id)
    }, zeichen('stern'), 'Dieses Wägeli bewerten'));
  }
  return block;
}

function bewertenFenster(ctx, truckId) {
  let gewaehlt = 0;
  const knoepfe = [];
  const zeile = h('div', { style: 'display:flex;gap:6px' });
  for (let i = 1; i <= 5; i++) {
    const b = h('button', {
      class: 'knopf knopf-rand', type: 'button', style: 'flex:1 1 0;padding:0',
      'aria-label': `${i} von 5`, text: String(i)
    });
    b.addEventListener('click', () => {
      gewaehlt = i;
      knoepfe.forEach((k, n) => k.className = `knopf ${n < i ? 'knopf-haupt' : 'knopf-rand'}`);
    });
    knoepfe.push(b);
    zeile.append(b);
  }
  const text = h('textarea', { class: 'feld', placeholder: 'Was war gut, was nicht? (freiwillig)', maxlength: '400' });
  let zu;
  const senden = h('button', { class: 'knopf knopf-haupt', type: 'button', text: 'Bewerten' });
  senden.addEventListener('click', async () => {
    if (!gewaehlt) { meldung('Zuerst Sterne wählen', 'fehler'); return; }
    try {
      await daten.bewerten(truckId, gewaehlt, text.value);
      meldung('Danke für die Bewertung');
      zu();
      ctx.neuZeichnen();
    } catch (e) { meldung(e.message, 'fehler'); }
  });
  zu = fenster({
    titel: 'Bewerten',
    rumpf: h('div', { class: 'block' },
      h('p', { class: 'klein gedimmt', text: '1 ist schlecht, 5 ist sehr gut.' }),
      zeile, text
    ),
    fuss: [senden]
  });
}

function meldeFenster(truckId) {
  const grund = h('select', { class: 'feld' },
    ...['Falsche Angaben', 'Wägeli steht nicht da', 'Hygiene', 'Preise stimmen nicht', 'Anderes']
      .map((g) => h('option', { value: g, text: g }))
  );
  const text = h('textarea', { class: 'feld', placeholder: 'Was ist passiert? (freiwillig)', maxlength: '400' });
  let zu;
  const senden = h('button', { class: 'knopf knopf-haupt', type: 'button', text: 'Melden' });
  senden.addEventListener('click', async () => {
    try {
      await daten.melden(truckId, grund.value, text.value);
      meldung('Die Meldung ist beim Betreiber');
      zu();
    } catch (e) { meldung(e.message, 'fehler'); }
  });
  zu = fenster({
    titel: 'Wägeli melden',
    rumpf: h('div', { class: 'block' },
      h('div', { class: 'feld-gruppe' }, h('label', { text: 'Grund' }), grund),
      h('div', { class: 'feld-gruppe' }, h('label', { text: 'Beschreibung' }), text)
    ),
    fuss: [senden]
  });
}

/* ---------- Warenkorb ---------- */

export async function ansichtWarenkorb(ctx) {
  const k = korb.lies();
  if (!k) {
    return {
      art: 'seite', titel: 'Warenkorb', zurueck: true,
      el: leerZustand('Der Warenkorb ist leer', 'Zuerst ein Wägeli und ein Gericht wählen.',
        h('button', { class: 'knopf knopf-haupt', type: 'button', onclick: () => ctx.router.geh('') }, 'Wägeli ansehen'))
    };
  }

  let truck, plan, posten;
  try {
    truck = await daten.truck(k.truckId);
    plan = (await daten.planFuerTruck(k.truckId)).find((p) => p.tag === isoTag()) || null;
    posten = await daten.tagesmenu(k.truckId, isoTag());
  } catch {
    korb.leeren();
    return fehlerAnsicht(ctx, 'Wägeli nicht verfügbar', 'Der Warenkorb wurde geleert.');
  }

  const mengen = new Map(k.posten.map((p) => [p.menuPostenId, p.menge]));
  const wurzel = h('div', { class: 'block' });
  const totalEl = h('div', { class: 't2 zahl' });
  const liste = h('div');

  const neuZeichnen = () => {
    liste.replaceChildren();
    let total = 0;
    for (const [id, menge] of mengen) {
      const p = posten.find((x) => x.id === id);
      if (!p) continue;
      total += p.preis * menge;
      const anzahlEl = h('span', { class: 'anzahl zahl', text: String(menge) });
      const minus = h('button', { type: 'button', 'aria-label': `${p.name}: eins weniger`, text: '−' });
      const plus = h('button', { type: 'button', 'aria-label': `${p.name}: eins mehr`, text: '+', disabled: menge >= 20 });
      const setzen = (n) => {
        if (n <= 0) mengen.delete(id); else mengen.set(id, Math.min(20, n));
        const zeilen = [...mengen.entries()].map(([menuPostenId, m]) => ({ menuPostenId, menge: m }));
        if (!zeilen.length) { korb.leeren(); ctx.router.geh(''); return; }
        korb.setze(k.truckId, zeilen);
        ctx.korbGeaendert?.();
        neuZeichnen();
      };
      minus.addEventListener('click', () => setzen(menge - 1));
      plus.addEventListener('click', () => setzen(menge + 1));

      liste.append(
        h('div', { class: 'menu-posten' },
          gerichtFoto(p),
          h('div', { class: 'menu-posten-text' },
            h('div', { style: 'font-weight:560', text: p.name }),
            h('div', { class: 'klein gedimmt zahl', text: `à ${chf(p.preis)}` })
          ),
          h('div', { class: 'mengen' }, minus, anzahlEl, plus),
          h('div', { class: 'zahl', style: 'min-width:92px;text-align:right;font-weight:560', text: chf(p.preis * menge) })
        )
      );
    }
    totalEl.textContent = chf(total);
  };

  wurzel.append(
    h('div', { class: 'block', style: 'gap:4px' },
      h('h1', { class: 't2', text: truck.name }),
      h('p', { class: 'klein gedimmt', text: plan ? `${plan.adresse} · ${plan.von} bis ${plan.bis}` : 'Kein Standort heute' })
    ),
    liste
  );
  neuZeichnen();

  // Bestellen geht nur mit Konto: der Truck muss wissen, wer abholt, und
  // Abholnummer, Status und Bewertung haengen an diesem Konto.
  if (!daten.angemeldet()) {
    wurzel.append(
      h('div', { class: 'trenner' }),
      h('div', { class: 'reihe', style: 'padding:0' },
        h('div', { class: 'reihe-inhalt' }, h('div', { style: 'font-weight:560', text: 'Total' })),
        totalEl),
      h('div', { class: 'trenner' }),
      anmeldeBlock(ctx, {
        titel: 'Zum Bestellen anmelden',
        text: 'Der Warenkorb bleibt erhalten. Nach der Anmeldung geht es hier weiter.'
      })
    );
    return { art: 'seite', titel: 'Warenkorb', zurueck: true, el: wurzel };
  }

  // Abholzeit
  const zeiten = abholZeiten(plan);
  // Eine blosse Uhrzeit sagt nichts darueber, ob das in fuenf Minuten ist
  // oder in zwei Stunden. Darum steht es bei den naechsten dabei.
  const inMinuten = (z) => Math.round((z.getTime() - Date.now()) / 60000);
  const zeitFeld = h('select', { class: 'feld' },
    ...zeiten.map((z, i) => {
      const min = inMinuten(z);
      const zusatz = i === 0 ? ' · so bald wie möglich' : min <= 60 ? ` · in ${min} Min.` : '';
      return h('option', { value: z.toISOString(), text: uhr(z) + zusatz });
    })
  );
  // Der Vorname steht auf dem Zettel am Truck. Wer angemeldet ist, hat ihn
  // schon hinterlegt, also wird er vorausgefuellt.
  const kontoVorname = (daten.konto()?.name || '').trim().split(/\s+/)[0] || '';
  const vorname = h('input', {
    class: 'feld', type: 'text', placeholder: 'Vorname', maxlength: '40',
    autocomplete: 'given-name', value: ablage.lies('vorname', '') || kontoVorname
  });
  const anmerkung = h('textarea', { class: 'feld', placeholder: 'Anmerkung, zum Beispiel ohne Zwiebeln (freiwillig)', maxlength: '200' });
  const fehlerEl = h('p', { class: 'feld-fehler' });

  wurzel.append(
    h('div', { class: 'trenner' }),
    h('div', { class: 'block' },
      h('h2', { class: 't3', text: 'Abholung' }),
      zeiten.length
        ? h('div', { class: 'feld-gruppe' }, h('label', { for: 'abholzeit', text: 'Abholzeit' }), zeitFeld)
        : hinweisKasten('Für heute ist keine Abholzeit mehr möglich.'),
      h('div', { class: 'feld-gruppe' }, h('label', { text: 'Vorname' }), vorname),
      h('div', { class: 'feld-gruppe' }, h('label', { text: 'Anmerkung' }), anmerkung),
      fehlerEl
    ),
    // Vor dem Bestellen muss klar sein, wie und wo bezahlt wird. Sonst
    // steht jemand mit Karte vor einem Truck, der nur Bargeld nimmt.
    h('div', { class: 'feldkarte' },
      reihe({
        titel: 'Zahlung vor Ort beim Wägeli',
        text: truck.zahlung?.length
          ? truck.zahlung.map((z) => ZAHLUNG_NAMEN[z] || z).join(', ')
          : 'Das Wägeli sagt vor Ort, was es annimmt'
      })
    )
  );

  // Beim Bestellen entsteht ein Vertrag mit dem Truck. Wo das steht, muss
  // man finden koennen, bevor man tippt, nicht erst im Profil.
  wurzel.append(h('p', { class: 'klein gedimmt', style: 'margin-top:-4px' },
    'Mit dem Bestellen gelten die ',
    h('button', {
      class: 'als-link', type: 'button',
      onclick: () => ctx.router.geh('bedingungen')
    }, 'Bestellbedingungen'),
    '.'
  ));

  const bestellen = h('button', {
    class: 'knopf knopf-haupt', type: 'button', disabled: !zeiten.length
  }, 'Bestellen');

  bestellen.addEventListener('click', async () => {
    fehlerEl.textContent = '';
    vorname.classList.remove('ist-fehler');
    const name = vorname.value.trim();
    if (name.length < 2) {
      vorname.classList.add('ist-fehler');
      fehlerEl.textContent = 'Vorname fehlt. Das Wägeli ruft damit die Bestellung auf.';
      vorname.focus();
      return;
    }
    bestellen.disabled = true;
    bestellen.textContent = 'Wird gesendet ...';
    try {
      await schutzPruefen();
      const b = await daten.bestellen({
        truckId: k.truckId,
        posten: [...mengen.entries()].map(([menuPostenId, menge]) => ({ menuPostenId, menge })),
        abholzeit: zeitFeld.value,
        vorname: name,
        anmerkung: anmerkung.value
      });
      ablage.schreib('vorname', name);
      korb.leeren();
      ctx.korbGeaendert?.();
      ctx.router.geh(`bestellung/${b.id}`);
      meldung(`Bestellt. Abholnummer ${b.nummer}`);
    } catch (e) {
      bestellen.disabled = false;
      bestellen.textContent = 'Bestellen';
      fehlerEl.textContent = e.message;
      if (e.code === 'grenze') {
        fehlerEl.textContent = `${e.message}. Zuerst eine abholen oder stornieren.`;
      }
    }
  });

  wurzel.append(
    h('div', { class: 'korb-balken' },
      h('div', { style: 'flex:0 0 auto' },
        h('div', { class: 'klein gedimmt', text: 'Total' }),
        totalEl
      ),
      bestellen
    )
  );

  return { art: 'seite', titel: 'Warenkorb', zurueck: true, el: wurzel };
}

/** Abholzeiten im Raster von 5 Minuten, ab 10 Minuten in der Zukunft. */
function abholZeiten(plan) {
  if (!plan) return [];
  const bis = zeitAmTag(plan.tag, plan.bis);
  const von = zeitAmTag(plan.tag, plan.von);
  let start = new Date(Math.max(Date.now() + 10 * 60000, von.getTime()));
  start.setSeconds(0, 0);
  start.setMinutes(Math.ceil(start.getMinutes() / 5) * 5);
  const liste = [];
  for (let t = start.getTime(); t <= bis.getTime() && liste.length < 72; t += 5 * 60000) {
    liste.push(new Date(t));
  }
  return liste;
}

/* ---------- Bestellung verfolgen ---------- */

const BAHN = [
  ['neu', 'Bestellt', 'Das Wägeli hat die Bestellung erhalten'],
  ['angenommen', 'Angenommen', 'Das Wägeli kocht'],
  ['bereit', 'Bereit', 'Zum Abholen bereit'],
  ['abgeholt', 'Abgeholt', 'Guten Appetit']
];

export async function ansichtBestellung(ctx, id) {
  let b;
  try { b = await daten.bestellung(id); }
  catch (e) { return fehlerAnsicht(ctx, 'Bestellung nicht gefunden', e.message); }

  statusWechselPruefen([b]);
  const truck = await daten.truck(b.truckId).catch(() => null);
  const plan = truck ? (await daten.planFuerTruck(b.truckId)).find((p) => p.tag === b.tag) : null;
  const abgebrochen = ['abgelehnt', 'storniert'].includes(b.status);
  const wurzel = h('div', { class: 'block' });

  if (abgebrochen) {
    wurzel.append(
      h('div', { class: 'nummer-karte' },
        h('span', { class: 'marke marke-rot', text: STATUS_TEXT[b.status] }),
        h('p', { class: 'klein gedimmt', style: 'text-align:center;margin-top:6px',
          text: b.status === 'abgelehnt' ? 'Das Wägeli konnte die Bestellung nicht annehmen.' : 'Du hast storniert.' })
      )
    );
  } else {
    wurzel.append(
      h('div', { class: 'nummer-karte' },
        h('div', { class: 'klein gedimmt', text: 'Abholnummer' }),
        h('div', { class: 'nummer', text: String(b.nummer) }),
        h('div', { class: 'klein gedimmt', text: `${b.vorname} · ${uhr(b.abholzeit)} (${relativ(b.abholzeit)})` })
      )
    );
  }

  // Bahn
  if (!abgebrochen) {
    const jetztIndex = BAHN.findIndex(([s]) => s === b.status);
    const bahn = h('div', { class: 'bahn' });
    BAHN.forEach(([status, titel, text], i) => {
      const eintrag = b.verlauf.find((v) => v.status === status);
      const klasse = i < jetztIndex ? 'erreicht' : i === jetztIndex ? 'erreicht jetzt' : '';
      bahn.append(
        h('div', { class: `bahn-schritt ${klasse}` },
          h('div', { class: 'bahn-spalte' },
            h('div', { class: 'bahn-kreis' }),
            i < BAHN.length - 1 ? h('div', { class: 'bahn-strich' }) : null
          ),
          h('div', { class: 'bahn-text' },
            h('div', { style: 'font-weight:560', text: titel }),
            h('div', { class: 'klein gedimmt', text: eintrag ? `${uhr(eintrag.zeit)} · ${text}` : text })
          )
        )
      );
    });
    wurzel.append(bahn);
  }

  // Truck und Weg
  if (truck) {
    const karteHalter = plan ? h('div', { class: 'mini-karte' }) : null;
    wurzel.append(
      h('div', { class: 'block', style: 'gap:8px' },
        h('h2', { class: 't3', text: 'Abholen bei' }),
        karteHalter,
        h('div', { class: 'feldkarte' },
          reihe({
            titel: truck.name,
            text: plan ? plan.adresse : 'Kein Standort hinterlegt',
            pfeil: true,
            aufKlick: () => ctx.router.geh(`truck/${truck.id}`)
          }),
          truck.telefon
            ? h('a', { class: 'reihe', href: `tel:${truck.telefon.replace(/\s/g, '')}`, style: 'color:inherit' },
                h('div', { class: 'reihe-inhalt' }, h('div', { style: 'font-weight:560', text: 'Anrufen' }),
                  h('div', { class: 'klein gedimmt', text: truck.telefon })),
                h('span', { class: 'reihe-pfeil' }, zeichen('telefon')))
            : null
        ),
        plan
          ? h('a', {
              class: 'knopf knopf-rand knopf-breit',
              href: routeUrl({ lat: plan.lat, lon: plan.lon, adresse: plan.adresse }),
              target: '_blank', rel: 'noopener noreferrer'
            }, zeichen('karte'), 'Route anzeigen')
          : null
      )
    );
    if (karteHalter) {
      ctx.nachAnzeige(() => miniKarte(karteHalter, { lat: plan.lat, lon: plan.lon, thema: ctx.thema(), foto: truck.foto }));
    }
  }

  // Positionen
  const positionen = h('div', { class: 'feldkarte' });
  for (const p of b.posten) {
    positionen.append(reihe({
      titel: `${p.menge}× ${p.name}`,
      rechts: h('span', { class: 'zahl', style: 'font-weight:560', text: chf(p.preis * p.menge) })
    }));
  }
  positionen.append(reihe({
    titel: 'Total',
    text: 'Zahlung vor Ort',
    rechts: h('span', { class: 'zahl t4', text: chf(b.total) })
  }));
  wurzel.append(
    h('div', { class: 'block', style: 'gap:8px' },
      h('h2', { class: 't3', text: 'Bestellung' }),
      b.anmerkung ? h('p', { class: 'klein gedimmt', text: `Anmerkung: ${b.anmerkung}` }) : null,
      positionen,
      h('p', { class: 'klein gedimmt-2', text: `Bestellt am ${datum(b.erstellt)} um ${uhr(b.erstellt)}` })
    )
  );

  if (['neu', 'angenommen'].includes(b.status)) {
    wurzel.append(h('button', {
      class: 'knopf knopf-rot knopf-breit', type: 'button',
      onclick: async () => {
        if (!(await frage({
          titel: 'Bestellung stornieren?',
          text: 'Das Wägeli sieht die Stornierung sofort.',
          jaText: 'Stornieren', gefaehrlich: true
        }))) return;
        try { await daten.stornieren(b.id); meldung('Storniert'); ctx.neuZeichnen(); }
        catch (e) { meldung(e.message, 'fehler'); }
      }
    }, 'Bestellung stornieren'));
  }

  // Wer zufrieden war, bestellt dasselbe wieder. Der Korb wird gefuellt
  // und die Truck-Seite zeigt, was davon heute im Angebot ist.
  if (['abgeholt', 'storniert', 'abgelehnt'].includes(b.status) && truck) {
    wurzel.append(h('button', {
      class: 'knopf knopf-haupt knopf-breit', type: 'button',
      onclick: async () => {
        const heute = new Set(await daten.tagesmenuIds(b.truckId, isoTag()).catch(() => []));
        const zeilen = b.posten
          .filter((p) => heute.has(p.menuPostenId))
          .map((p) => ({ menuPostenId: p.menuPostenId, menge: p.menge }));
        if (zeilen.length) korb.setze(b.truckId, zeilen);
        if (zeilen.length < b.posten.length) {
          meldung(zeilen.length ? 'Nicht alles ist heute im Angebot' : 'Heute nicht im Angebot');
        }
        ctx.router.geh(`truck/${b.truckId}`);
      }
    }, 'Nochmals bestellen'));
  }

  return { art: 'seite', titel: `Bestellung ${b.nummer}`, zurueck: true, el: wurzel, lebend: true };
}

/* ---------- Bestellungen ---------- */

export async function ansichtBestellungen(ctx) {
  // Ohne Konto gibt es nichts zu zeigen: Bestellungen haengen am Konto.
  if (!daten.angemeldet()) {
    return {
      art: 'entdecken', titel: 'Bestellungen',
      el: h('div', { class: 'block' },
        h('h1', { class: 't2', text: 'Bestellungen' }),
        anmeldeBlock(ctx, {
          text: 'Melde dich an, dann siehst du hier deine Bestellungen mit Status und Abholnummer.'
        })),
      kartenPunkte: null
    };
  }
  const alle = await daten.meineBestellungen();
  // Wer auf sein Essen wartet, soll den Wechsel hoeren und nicht alle
  // zehn Sekunden hinschauen muessen.
  statusWechselPruefen(alle);
  const offene = alle.filter((b) => OFFENE_STATUS.includes(b.status));
  const alte = alle.filter((b) => !OFFENE_STATUS.includes(b.status));
  const wurzel = h('div', { class: 'block' });

  if (!alle.length) {
    return {
      art: 'entdecken', titel: 'Bestellungen', el: leerZustand(
        'Noch keine Bestellung',
        'Wähle ein Wägeli und bestelle vor. Du siehst hier den Status und die Abholnummer.',
        h('button', { class: 'knopf knopf-haupt', type: 'button', onclick: () => ctx.router.geh('') }, 'Wägeli ansehen')
      ),
      kartenPunkte: null
    };
  }

  const bauen = (titel, liste) => {
    if (!liste.length) return null;
    const karte = h('div', { class: 'feldkarte' });
    for (const b of liste) {
      const stueck = b.posten.reduce((s, p) => s + p.menge, 0);
      karte.append(reihe({
        titel: b.truckName,
        text: `${tagName(b.tag)} ${uhr(b.abholzeit)} · ${stueck} ${stueck === 1 ? 'Stück' : 'Stück'} · ${chf(b.total)}`,
        marke: h('span', {
          class: `marke ${b.status === 'bereit' ? 'marke-offen' : ['abgelehnt', 'storniert'].includes(b.status) ? 'marke-rot' : 'marke-blau'}`,
          text: STATUS_TEXT[b.status]
        }),
        rechts: OFFENE_STATUS.includes(b.status) ? h('span', { class: 'zahl t4', text: `#${b.nummer}` }) : null,
        pfeil: true,
        aufKlick: () => ctx.router.geh(`bestellung/${b.id}`)
      }));
    }
    return h('div', { class: 'block', style: 'gap:8px' }, h('h2', { class: 't3', text: titel }), karte);
  };

  wurzel.append(h('h1', { class: 't2', text: 'Bestellungen' }));
  const o = bauen(`Offen (${offene.length} von ${MAX_OFFEN})`, offene);
  if (o) wurzel.append(o);
  const a = bauen('Frühere', alte.slice(0, 30));
  if (a) wurzel.append(a);

  return { art: 'entdecken', titel: 'Bestellungen', el: wurzel, kartenPunkte: null, lebend: true };
}

/* ---------- Profil ---------- */

export async function ansichtProfil(ctx) {
  const { zustand } = ctx;
  const ort = zustand.get().ort;
  const thema = ablage.lies('thema', 'auto');
  const wurzel = h('div', { class: 'block' });

  // Konto. Bestellen geht nur angemeldet, darum steht es zuoberst.
  const konto = daten.konto();

  // Nicht angemeldet: die Seite ist zuerst eine Anmeldung, wie man sie von
  // den grossen Apps kennt. Ein Knopf fuer Kunden, darunter der Weg fuer
  // Inhaber eines Wägeli. Standort und Darstellung folgen weiter unten.
  if (!konto) {
    wurzel.append(
      h('div', { class: 'block anmelde-karte' },
        h('h1', { class: 't1', text: 'Anmelden' }),
        h('p', { class: 'gedimmt', text: 'Vorbestellen, Abholnummer bekommen und sehen, wann das Essen bereit ist.' }),
        googleKnopf(ctx),
        h('p', { class: 'klein gedimmt-2', text: 'Truckify sieht nur Name und E-Mail-Adresse. Kein Passwort, keine Werbung.' }),
        h('div', { class: 'anmelde-inhaber' },
          h('div', { class: 'block', style: 'gap:2px' },
            h('div', { style: 'font-weight:560', text: 'Du hast ein Wägeli?' }),
            h('div', { class: 'klein gedimmt', text: 'Menü, Standort und Bestellungen verwalten' })
          ),
          h('button', {
            class: 'knopf knopf-rand', type: 'button',
            onclick: () => ctx.router.geh('portal')
          }, 'Als Inhaber anmelden')
        )
      )
    );
  } else {
    wurzel.append(h('h1', { class: 't2', text: 'Profil' }));
  }

  if (konto) wurzel.append(
    h('div', { class: 'block', style: 'gap:8px' },
      h('h2', { class: 't3', text: 'Konto' }),
      h('div', { class: 'feldkarte' },
            reihe({
              titel: konto.name || konto.email || 'Angemeldet',
              text: konto.name && konto.email ? konto.email : 'Mit Google angemeldet'
            }),
            reihe({
              titel: 'Abmelden',
              pfeil: true,
              aufKlick: async () => { signalZuruecksetzen(); await daten.abmelden(); meldung('Abgemeldet'); ctx.neuZeichnen(); }
            })
          )
    )
  );

  wurzel.append(
    h('div', { class: 'block', style: 'gap:8px' },
      h('h2', { class: 't3', text: 'Standort' }),
      h('div', { class: 'feldkarte' },
        reihe({
          titel: ort ? ort.name || 'Mein Standort' : 'Nicht gesetzt',
          text: ort ? 'Liste und Karte richten sich danach' : 'Für Distanzen und die Reihenfolge',
          pfeil: true,
          aufKlick: () => standortFenster(ctx)
        })
      )
    )
  );

  const themaKarte = h('div', { class: 'feldkarte' });
  for (const [wert, titel, text] of [
    ['auto', 'Wie das Gerät', 'Folgt der Einstellung des Systems'],
    ['hell', 'Hell', null],
    ['dunkel', 'Dunkel', null]
  ]) {
    themaKarte.append(reihe({
      titel, text,
      rechts: thema === wert ? h('span', { class: 'reihe-haken' }, zeichen('haken')) : null,
      aufKlick: () => { ctx.themaSetzen(wert); ctx.neuZeichnen(); }
    }));
  }
  wurzel.append(h('div', { class: 'block', style: 'gap:8px' }, h('h2', { class: 't3', text: 'Darstellung' }), themaKarte));

  const rolle = daten.rolle();
  const portalKarte = h('div', { class: 'feldkarte' });
  // Ohne Konto steht der Weg fuer Inhaber schon oben bei der Anmeldung.
  if (konto) portalKarte.append(reihe({
    titel: 'Truck-Portal',
    text: rolle === 'truck' ? 'Angemeldet als Truck' : 'Für Betreiber eines Foodtrucks',
    pfeil: true,
    aufKlick: () => ctx.router.geh('portal')
  }));
  portalKarte.append(reihe({
    titel: 'Verwaltung',
    text: rolle === 'admin' ? 'Angemeldet als Betreiber' : 'Nur für den Betreiber der Plattform',
    pfeil: true,
    aufKlick: () => ctx.router.geh('admin')
  }));
  wurzel.append(h('div', { class: 'block', style: 'gap:8px' }, h('h2', { class: 't3', text: 'Für Betreiber' }), portalKarte));

  const push = pushSchalter({
    titel: 'Meldungen',
    hinweis: 'Eine kurze Meldung, sobald eine Bestellung bereit ist. Sonst nichts.'
  });
  if (push) wurzel.append(push);

  const install = installBlock();
  if (install) wurzel.append(install);

  const rechtKarte = h('div', { class: 'feldkarte' });
  rechtKarte.append(reihe({ titel: 'Impressum', pfeil: true, aufKlick: () => ctx.router.geh('impressum') }));
  rechtKarte.append(reihe({ titel: 'Bestellbedingungen', pfeil: true, aufKlick: () => ctx.router.geh('bedingungen') }));
  rechtKarte.append(reihe({ titel: 'Datenschutz', pfeil: true, aufKlick: () => ctx.router.geh('datenschutz') }));
  wurzel.append(h('div', { class: 'block', style: 'gap:8px' }, h('h2', { class: 't3', text: 'Rechtliches' }), rechtKarte));

  // Zurücksetzen gibt es nur ohne Datenbank.
  wurzel.append(
    mitDatenbank
      ? h('p', { class: 'klein gedimmt-2', style: 'margin-top:8px',
                 text: `Truckify ${konfig.version} · Daten in Supabase, Region Zürich.` })
      : h('div', { class: 'block', style: 'gap:2px;margin-top:8px;align-items:flex-start' },
          h('p', { class: 'klein gedimmt-2', style: 'margin:0',
                   text: `Truckify ${konfig.version} · Beispiel-Daten, noch ohne Datenbank.` }),
          h('button', {
            class: 'knopf-text klein', type: 'button',
            onclick: async () => {
              if (!(await frage({ titel: 'Zurücksetzen?', text: 'Beispiel-Daten und eigene Bestellungen gehen verloren.', jaText: 'Zurücksetzen', gefaehrlich: true }))) return;
              korb.leeren();
              await daten.zuruecksetzen();
              meldung('Zurückgesetzt');
              ctx.router.geh('');
            }
          }, 'Beispiel-Daten zurücksetzen')
        )
  );

  return { art: 'entdecken', titel: 'Profil', el: wurzel, kartenPunkte: null };
}

/* ---------- Rechtliches ---------- */

const PLATZHALTER = 'Noch auszufüllen';

export function ansichtImpressum(ctx) {
  const b = konfig.betreiber;
  const fehlt = !impressumVollstaendig();
  const wurzel = h('div', { class: 'block' },
    h('h1', { class: 't2', text: 'Impressum' }),
    h('div', { class: 'feldkarte' },
      reihe({ titel: 'Verantwortlich', text: b.verantwortlich || PLATZHALTER }),
      reihe({ titel: 'Adresse', text: b.adresse || PLATZHALTER }),
      reihe({ titel: 'E-Mail', text: b.email || PLATZHALTER }),
      b.telefon ? reihe({ titel: 'Telefon', text: b.telefon }) : null,
      reihe({ titel: 'Handelsregister', text: b.handelsregister || 'Kein Eintrag' })
    ),
    fehlt
      ? hinweisKasten('Diese Seite ist noch nicht ausgefüllt. Die Angaben stehen in app/js/konfig.js und sind vor dem Start rechtlich zu prüfen.')
      : null
  );
  return { art: 'seite', titel: 'Impressum', zurueck: true, el: wurzel };
}

/**
 * Was beim Bestellen gilt. Kurz und in gewoehnlichem Deutsch. Der
 * Vertrag kommt mit dem Truck zustande, nicht mit Truckify: das muss
 * dastehen, sonst haftet der Betreiber fuer fremdes Essen.
 */
export function ansichtBedingungen(ctx) {
  const wurzel = h('div', { class: 'block' },
    h('h1', { class: 't2', text: 'Bestellbedingungen' }),
    h('p', { class: 'gedimmt', text: 'Kurz zusammengefasst, was beim Vorbestellen gilt.' }),
    h('div', { class: 'feldkarte' },
      reihe({
        titel: 'Mit wem der Vertrag zustande kommt',
        text: `${konfig.name} vermittelt nur. Gekauft wird beim Truck, der kocht. Fragen zum Essen, zu Zutaten und zu Allergenen gehen an ihn.`
      }),
      reihe({
        titel: 'Bezahlen',
        text: 'Vor Ort beim Truck, beim Abholen. Welche Zahlungsarten er nimmt, steht auf seiner Seite. Über die App wird nichts belastet.'
      }),
      reihe({
        titel: 'Abholen',
        text: 'Zur gewählten Zeit am angegebenen Standort, mit der Abholnummer. Wer nicht kommt, zahlt nichts, aber das Essen ist gekocht: bitte rechtzeitig stornieren.'
      }),
      reihe({
        titel: 'Stornieren',
        text: 'In der App, solange der Truck die Bestellung noch nicht angenommen hat. Danach beim Truck anrufen.'
      }),
      reihe({
        titel: 'Wenn der Truck ablehnt',
        text: 'Der Truck kann eine Bestellung ablehnen, etwa wenn etwas ausverkauft ist. Dann entstehen keine Kosten.'
      }),
      reihe({
        titel: 'Preise',
        text: 'In Schweizer Franken, inklusive Mehrwertsteuer. Massgebend ist der Preis im Moment der Bestellung.'
      }),
      reihe({
        titel: 'Konto und Missbrauch',
        text: 'Ein Konto pro Person, höchstens drei offene Bestellungen. Wer wiederholt bestellt und nicht abholt, kann gesperrt werden.'
      })
    ),
    hinweisKasten('Vor dem Start rechtlich prüfen lassen.')
  );
  return { art: 'seite', titel: 'Bestellbedingungen', zurueck: true, el: wurzel };
}

export function ansichtDatenschutz(ctx) {
  const wurzel = h('div', { class: 'block' },
    h('h1', { class: 't2', text: 'Datenschutz' }),
    h('p', { class: 'gedimmt', text: mitDatenbank
      ? 'Für den Betrieb der App werden nur die Daten gespeichert, die eine Bestellung braucht.'
      : 'In dieser Fassung bleiben alle Daten im Browser. Es werden keine Daten an einen Server gesendet.' }),
    h('div', { class: 'feldkarte' },
      reihe({ titel: 'Standort', text: 'Nur im Gerät, nur solange die App offen ist. Wird nie gesendet.' }),
      reihe({ titel: 'Bestellungen', text: mitDatenbank
        ? 'Vorname, Anmerkung, Positionen und Abholzeit. Sichtbar für den gewählten Truck und den Betreiber.'
        : 'Im Speicher des Browsers, mit Vorname und Anmerkung.' }),
      mitDatenbank
        ? reihe({ titel: 'Speicherort', text: 'Supabase, Region Zürich (Schweiz).' })
        : null,
      reihe({ titel: 'Kartenkacheln', text: 'Die Karte lädt Kacheln von OpenFreeMap. Dabei wird die IP-Adresse übermittelt.' }),
      reihe({ titel: 'Auswertung', text: 'Keine Zählpixel, keine Werbung, keine fremden Skripte.' }),
      konfig.betreiber.email
        ? reihe({ titel: 'Auskunft und Löschung', text: konfig.betreiber.email })
        : null
    ),
    hinweisKasten(mitDatenbank
      ? 'Vor dem Start rechtlich prüfen lassen.'
      : 'Mit der Datenbank in Phase 2 ändert sich dieser Text. Vor dem Start rechtlich prüfen lassen.')
  );
  return { art: 'seite', titel: 'Datenschutz', zurueck: true, el: wurzel };
}

/* ---------- Fehler ---------- */

export function fehlerAnsicht(ctx, titel, text) {
  // Der Kopf traegt nur den Pfeil. Stuende die Meldung auch dort, saehe man
  // den gleichen Satz zweimal untereinander.
  return {
    art: 'seite', titel: '', zurueck: true,
    el: h('div', { class: 'leer' },
      h('h1', { class: 't3', text: titel }),
      text ? h('p', { text }) : null,
      h('button', { class: 'knopf knopf-haupt', type: 'button', onclick: () => ctx.router.geh('') }, 'Zur Übersicht'))
  };
}
