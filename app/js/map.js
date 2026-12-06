// Karte mit MapLibre GL und OpenFreeMap. Echte Strassenkarte, kein Schlüssel.

import { h, esc, zeichen } from './core.js';
import { ersatzKarte } from './karte-ersatz.js';

const STIL = {
  hell: 'https://tiles.openfreemap.org/styles/positron',
  dunkel: 'https://tiles.openfreemap.org/styles/dark'
};

export const SCHWEIZ = { lat: 46.8182, lon: 8.2275, zoom: 7.2 };
// Weit genug, damit die Schweiz auch neben dem Panel und ueber dem Blatt
// ganz ins Bild passt: MapLibre klemmt jede Verschiebung, sobald das Bild
// so gross ist wie dieser Rahmen. Nur gegen das Abdriften nach Afrika.
const GRENZEN = [[0.5, 40.5], [16.5, 52.5]];

/**
 * Platz, den ein Truck-Schildchen braucht, in Bildpunkten. Breiter als
 * hoch, weil der Name daneben steht. Was naeher liegt, wird zusammengefasst.
 */
const RASTER_X = 118;
const RASTER_Y = 46;

/** Abstand zweier Punkte, gemessen in Schildchen-Breiten. */
function naehe(a, b) {
  return Math.hypot((a.x - b.x) / RASTER_X, (a.y - b.y) / RASTER_Y);
}

/**
 * Der dunkle Stil von OpenFreeMap ist fast schwarz in schwarz: Wasser
 * rgb(27,27,29) neben Land rgb(12,12,12), Ortsnamen in Grau 101. Auf dem
 * Handy sieht man davon nichts. Darum werden die Farben hier auf das
 * Design der App gezogen, mit denselben Toenen wie die Ersatzkarte:
 * ruhiges Dunkelgrau fuer Land, ein echtes Blau fuer Wasser, Strassen,
 * die man als Strassen erkennt, und lesbare Namen.
 */
const DUNKEL_TOENE = {
  background: ['background-color', '#131316'],
  water: ['fill-color', '#1c3645'],
  waterway: ['line-color', '#274457'],
  water_name: ['text-color', '#7aa8c2'],
  landcover_wood: ['fill-color', '#191c1a'],
  landuse_park: ['fill-color', '#191c1a'],
  landuse_residential: ['fill-color', '#17171a'],
  building: ['fill-color', '#1d1d21'],
  highway_path: ['line-color', '#232329'],
  highway_minor: ['line-color', '#2a2a30'],
  highway_major_inner: ['line-color', '#3a3a42'],
  highway_major_subtle: ['line-color', '#2e2e35'],
  highway_major_casing: ['line-color', '#17171b'],
  highway_motorway_inner: ['line-color', '#47474f'],
  highway_motorway_subtle: ['line-color', '#33333a'],
  highway_motorway_casing: ['line-color', '#17171b'],
  railway: ['line-color', '#2f2f36'],
  railway_minor: ['line-color', '#2a2a30'],
  railway_transit: ['line-color', '#2a2a30'],
  boundary_state: ['line-color', '#45454f'],
  'boundary_country_z0-4': ['line-color', '#5f5f69'],
  'boundary_country_z5-': ['line-color', '#5f5f69'],
  highway_name_other: ['text-color', '#86868f'],
  highway_name_motorway: ['text-color', '#86868f']
};

/** Ortsnamen im dunklen Stil: hell genug zum Lesen, mit dunklem Saum. */
const DUNKEL_NAMEN = ['place_other', 'place_suburb', 'place_village', 'place_town',
  'place_city', 'place_city_large', 'place_state', 'place_country_other',
  'place_country_minor', 'place_country_major'];

/**
 * Im hellen Stil ist Wasser grau (194,200,202). Auf der Ersatzkarte ist
 * es blau. Dieselbe App soll nicht zwei Sprachen sprechen, darum hier
 * dieselben Toene wie dort.
 */
const HELL_TOENE = {
  background: ['background-color', '#f5f5f2'],
  water: ['fill-color', '#bfd8ea'],
  waterway: ['line-color', '#abc9de'],
  water_name: ['text-color', '#5a86a3'],
  landcover_wood: ['fill-color', '#e4eae0'],
  landuse_park: ['fill-color', '#e4eae0']
};

function toenen(karte, thema) {
  const setze = (id, eigenschaft, wert) => {
    try { karte.setPaintProperty(id, eigenschaft, wert); } catch { /* Ebene fehlt */ }
  };
  if (thema !== 'dunkel') {
    for (const [id, [eigenschaft, wert]] of Object.entries(HELL_TOENE)) setze(id, eigenschaft, wert);
    setze('water_name', 'text-halo-color', 'rgba(255,255,255,0.85)');
    return;
  }
  for (const [id, [eigenschaft, wert]] of Object.entries(DUNKEL_TOENE)) setze(id, eigenschaft, wert);
  for (const id of ['water_name', ...DUNKEL_NAMEN]) {
    setze(id, 'text-halo-color', 'rgba(10,10,12,0.9)');
    setze(id, 'text-halo-width', 1.4);
  }
  for (const id of DUNKEL_NAMEN) setze(id, 'text-color', '#e4e4e9');
  // Der dunkle Stil schreibt Ortsnamen in Grossbuchstaben, der helle nicht.
  // Zwei Schreibweisen fuer dieselbe Karte, also hier wie dort gemischt.
  for (const id of ['water_name', ...DUNKEL_NAMEN]) {
    try { karte.setLayoutProperty(id, 'text-transform', 'none'); } catch { /* Ebene fehlt */ }
  }
  // Grosse Staedte stehen ueber den kleinen, auch im Dunkeln.
  setze('place_other', 'text-color', '#9a9aa3');
  setze('place_suburb', 'text-color', '#9a9aa3');
  setze('place_village', 'text-color', '#c2c2ca');
}

/**
 * Die Kacheln bringen jeden Namen in mehreren Sprachen. Ohne Zutun zeigt
 * der Stil die englische Fassung: "Switzerland" statt "Schweiz". Fuer eine
 * Schweizer App ist das falsch, darum zuerst Deutsch, dann der Name vor Ort.
 */
function deutschBeschriften(karte) {
  let stil;
  try { stil = karte.getStyle(); } catch { return; }
  for (const ebene of stil?.layers || []) {
    if (ebene.type !== 'symbol' || !ebene.layout || !('text-field' in ebene.layout)) continue;
    try {
      karte.setLayoutProperty(ebene.id, 'text-field',
        ebene.id.includes('country')
          // Laender auf Deutsch: sonst steht "Switzerland" auf der Karte.
          ? ['coalesce', ['get', 'name:de'], ['get', 'name']]
          // Orte in der Landessprache, wie es die Schweiz schreibt:
          // Sion, nicht Sitten, Delémont, nicht Delsberg.
          : ['coalesce', ['get', 'name:latin'], ['get', 'name'], ['get', 'name:de']]);
    } catch { /* diese Ebene nicht */ }
  }
}

/** Mitte einer Gruppe in Bildpunkten. */
function mitte(gruppe) {
  return {
    x: gruppe.reduce((s, p) => s + p.px.x, 0) / gruppe.length,
    y: gruppe.reduce((s, p) => s + p.px.y, 0) / gruppe.length
  };
}

function mlVorhanden() {
  return typeof window !== 'undefined' && !!window.maplibregl;
}

/**
 * Hauptkarte. Zeigt Trucks als Foto-Marker, fasst sie bei kleinem
 * Massstab zusammen und zeichnet den eigenen Standort.
 */
export class Hauptkarte {
  constructor(halter, { aufTruck, aufOrt, aufLeer } = {}) {
    this.halter = halter;
    this.aufTruck = aufTruck || (() => {});
    this.aufOrt = aufOrt || (() => {});
    this.aufLeer = aufLeer || (() => {});
    this.punkte = [];
    this.marker = [];
    this.ersatz = null;
    this.zoomleiste = null;
    this.zurueck = null;
    this.beobachter = null;
    this.ich = null;
    this.gewaehlt = null;
    this.ichMarker = null;
    this.ortWaehlen = false;
    this.karte = null;
    this.thema = 'hell';
    this.bereit = false;
    // Solange niemand geschoben oder gezoomt hat, darf die App den
    // Ausschnitt setzen. Danach nie mehr: der Benutzer hat das Sagen.
    this.beruehrt = false;
    this._warteschlange = [];
  }

  /**
   * Knoepfe, die auf der Karte liegen: Zoom auf dem Desktop, und ein
   * Knopf zurueck zu den Trucks, sobald keiner mehr im Bild ist. Ohne
   * den verliert man sich beim Schieben und kommt nicht zurueck.
   */
  #knoepfeBauen() {
    const ziel = this.halter.parentElement?.querySelector('.karte-knoepfe');
    if (!ziel) return;
    ziel.replaceChildren();

    // Auf dem Handy zoomt man mit zwei Fingern, und der Platz neben dem
    // Blatt ist knapp. Darum Zoomknoepfe nur auf dem Desktop.
    if (document.body.dataset.art !== 'handy') {
      const zoom = (zeichen, name, um) => {
        const k = h('button', { class: 'karte-zoom', type: 'button', 'aria-label': name, title: name, text: zeichen });
        k.addEventListener('click', () => {
          if (!this.karte) return;
          this.beruehrt = true;
          this.karte.easeTo({ zoom: this.karte.getZoom() + um, duration: 260 });
        });
        return k;
      };
      this.zoomleiste = h('div', { class: 'karte-zoomleiste' },
        zoom('+', 'Näher', 1), zoom('−', 'Weiter weg', -1));
      ziel.append(this.zoomleiste);
    }

    this.zurueck = h('button', {
      class: 'knopf knopf-rand klein karte-zurueck', type: 'button', hidden: true,
      text: 'Trucks zeigen'
    });
    this.zurueck.addEventListener('click', () => {
      this.beruehrt = false;
      if (this.ersatz) this.ersatz.passeAn(this.punkte);
      else this.#aufPunkteFassen();
      this.zurueck.hidden = true;
    });
    ziel.append(this.zurueck);
  }

  /**
   * Steht noch ein Truck im freien Teil des Bildes? Sonst taucht der
   * Knopf auf, der zurueckfuehrt.
   */
  #sichtPruefen() {
    if (!this.zurueck) return;
    if (!this.punkte.length) { this.zurueck.hidden = true; return; }
    const b = this.halter.getBoundingClientRect();
    const p = this.#polster();
    const marker = this.halter.parentElement?.querySelectorAll('.marker, .haufen, .ersatz-punkt, .ersatz-haufen') || [];
    let drin = false;
    for (const el of marker) {
      const r = el.getBoundingClientRect();
      if (r.width === 0) continue;
      const x = r.left + r.width / 2;
      const y = r.top + r.height / 2;
      if (x > b.left + p.left && x < b.right - p.right && y > b.top + p.top && y < b.bottom - p.bottom) {
        drin = true;
        break;
      }
    }
    this.zurueck.hidden = drin;
  }

  starten(thema) {
    this.thema = thema;
    if (!mlVorhanden()) {
      this.halter.append(
        h('div', { class: 'leer' },
          h('div', { class: 't3', text: 'Karte nicht verfuegbar' }),
          h('p', { text: 'Die Kartenbibliothek konnte nicht geladen werden. Die Liste funktioniert weiter.' })
        )
      );
      return null;
    }
    this.karte = new maplibregl.Map({
      container: this.halter,
      style: STIL[thema] || STIL.hell,
      center: [SCHWEIZ.lon, SCHWEIZ.lat],
      zoom: SCHWEIZ.zoom,
      minZoom: 5.5,
      maxZoom: 19,
      maxBounds: GRENZEN,
      attributionControl: { compact: true },
      dragRotate: false,
      pitchWithRotate: false,
      touchPitch: false,
      fadeDuration: 120
    });
    this.karte.touchZoomRotate.disableRotation();
    this.karte.keyboard.enable();

    this.karte.on('load', () => {
      this.bereit = true;
      deutschBeschriften(this.karte);
      toenen(this.karte, this.thema);
      this.#startAusschnitt();
      this.zeichnen();
      this.#nachholen();
    });
    this.karte.on('move', () => this.zeichnen());
    this.karte.on('movestart', (e) => { if (e.originalEvent) this.beruehrt = true; });
    this.karte.on('moveend', () => this.#sichtPruefen());
    this.karte.on('click', (e) => {
      if (this.ortWaehlen) {
        this.ortWaehlen = false;
        this.halter.style.cursor = '';
        this.aufOrt({ lat: e.lngLat.lat, lon: e.lngLat.lng });
      } else {
        this.aufLeer();
      }
    });
    fehlerStillLegen(this.karte);
    this.#knoepfeBauen();
    this.#groesseBeobachten();
    this.#ersatzWennLeer(thema);
    return this.karte;
  }

  /**
   * Wird die Karte groesser oder kleiner (Fenster, Tastatur, Blatt), passt
   * der Ausschnitt nicht mehr. Solange niemand selbst geschoben hat, wird
   * neu auf die Trucks gefasst.
   */
  #groesseBeobachten() {
    if (this.beobachter || typeof ResizeObserver !== 'function') return;
    let w = 0;
    let hh = 0;
    this.beobachter = new ResizeObserver(() => {
      const b = this.halter.getBoundingClientRect();
      if (Math.abs(b.width - w) < 2 && Math.abs(b.height - hh) < 2) return;
      w = b.width;
      hh = b.height;
      if (!this.beruehrt) {
        if (this.ersatz) this.ersatz.passeAn?.(this.punkte);
        else this.#aufPunkteFassen();
      }
      this.#sichtPruefen();
    });
    this.beobachter.observe(this.halter);
  }

  /**
   * Beim Start die ganze Schweiz zeigen, aber nur im freien Teil: Panel
   * und Blatt liegen ueber der Karte.
   */
  /**
   * Panel und Blatt der App liegen ueber der Karte. Was gezeigt wird,
   * gehoert in den Teil, der frei bleibt.
   */
  #polster() {
    const b = this.halter.getBoundingClientRect();
    // Beim ersten Zeichnen steht data-art noch nicht immer, darum auch die
    // Breite pruefen. Sonst rechnet das Handy mit dem Polster des Panels.
    const handy = document.body.dataset.art === 'handy' || b.width < 700;
    return handy
      ? { top: 52, right: 24, bottom: Math.round(b.height * 0.54), left: 24 }
      : b.left > 100
        ? { top: 32, right: 32, bottom: 32, left: 32 }
        : { top: 32, right: 32, bottom: 32, left: Math.min(600, b.width * 0.55) };
  }

  /**
   * Beim Start auf die Trucks zoomen, nicht auf das Land. Wer die App
   * oeffnet, will Essen sehen und nicht die Schweiz von oben.
   */
  #aufPunkteFassen() {
    const b = this.halter.getBoundingClientRect();
    if (b.width < 80 || b.height < 80 || !this.punkte.length) return;
    const p0 = this.#polster();
    // Die Schildchen sind breiter als der Punkt, auf dem sie sitzen. Ohne
    // diesen Zuschlag haengt der aeusserste Name halb aus dem Bild.
    const pad = {
      top: p0.top + 26, right: p0.right + 76,
      bottom: p0.bottom + 26, left: p0.left + 76
    };
    if (b.width - pad.left - pad.right < 80 || b.height - pad.top - pad.bottom < 80) return;
    this.#spaeter(() => {
      const r = new maplibregl.LngLatBounds();
      for (const p of this.punkte) r.extend([p.lon, p.lat]);
      try {
        this.karte.fitBounds(r, { padding: pad, maxZoom: 13.4, animate: false });
      } catch { /* zu kleine Flaeche */ }
    });
  }

  #startAusschnitt() {
    const b = this.halter.getBoundingClientRect();
    const pad = this.#polster();
    if (b.width < 80 || b.height < 80) return;
    try {
      // fitBounds rechnet ungleiches Polster doppelt und zoomt dann zu
      // weit heraus. Darum erst auf die ganze Flaeche passen, dann um den
      // freien Anteil verkleinern und um das halbe Polster schieben.
      this.karte.fitBounds([[5.96, 45.82], [10.49, 47.81]], { animate: false });
      const freiB = b.width - pad.left - pad.right;
      const freiH = b.height - pad.top - pad.bottom;
      if (freiB < 80 || freiH < 80) return;
      // Wie gross die Schweiz jetzt ist, und wie stark sie kleiner werden
      // muss, damit sie neben Panel und Blatt ganz ins Bild passt.
      const ecke1 = this.karte.project([5.96, 47.81]);
      const ecke2 = this.karte.project([10.49, 45.82]);
      const istB = Math.abs(ecke2.x - ecke1.x);
      const istH = Math.abs(ecke2.y - ecke1.y);
      if (istB < 1 || istH < 1) return;
      this.karte.setZoom(this.karte.getZoom() + Math.log2(Math.min(freiB / istB, freiH / istH)));
      this.karte.panBy([(pad.right - pad.left) / 2, (pad.bottom - pad.top) / 2], { animate: false });
    } catch { /* zu kleine Flaeche */ }
  }

  /**
   * Kommt der Kartenstil nicht, bleibt sonst eine leere Flaeche stehen.
   * Dann uebernimmt die Ersatzkarte: Umriss der Schweiz mit den Trucks
   * darauf. Sie laedt nichts nach und geht darum immer.
   */
  #ersatzWennLeer(thema, sekunden = 7) {
    const k = this.karte;
    if (!k) return;
    const uhr = setTimeout(() => {
      if (k.loaded && k.loaded()) return;
      this.#aufErsatz(thema);
    }, sekunden * 1000);
    k.on('load', () => clearTimeout(uhr));
    k.on('styledata', () => clearTimeout(uhr));
  }

  #aufErsatz(thema) {
    if (this.ersatz) return;
    try { this.karte.remove(); } catch { /* war schon weg */ }
    this.karte = null;
    this.halter.replaceChildren();
    // Die Ersatzkarte bringt ihre eigene Zoomleiste mit.
    this.zoomleiste?.remove();
    this.zoomleiste = null;
    this.ersatz = ersatzKarte(this.halter, {
      aufTruck: this.aufTruck, aufOrt: this.aufOrt, aufLeer: this.aufLeer,
      aufGezeichnet: () => this.#sichtPruefen()
    });
    this.bereit = true;
    this.ersatz.setzePunkte(this.punkte);
    if (this.gewaehlt) this.ersatz.waehle(this.gewaehlt);
    if (this.ich) this.ersatz.zeigeIch(this.ich);
    this.#nachholen();
    // Ein zweiter Versuch, falls das Netz spaeter da ist.
    const nochmals = h('button', { class: 'knopf knopf-rand klein ersatz-nochmals', type: 'button', text: 'Karte laden' });
    nochmals.addEventListener('click', () => {
      this.ersatz.weg();
      this.ersatz = null;
      this.halter.replaceChildren();
      this.bereit = false;
      this.starten(thema);
      this.setzePunkte(this.punkte);
    });
    this.halter.append(nochmals);
  }

  #spaeter(f) {
    if (this.bereit) { if (this.karte) f(); return; }
    this._warteschlange.push(f);
  }

  /**
   * Aufgeschobene Kartenbefehle nachholen. Nur wenn die echte Karte noch
   * steht: uebernimmt die Ersatzkarte, ist sie weg, und ein nachgeholtes
   * flyTo wuerde die App mit einem Fehler anhalten.
   */
  #nachholen() {
    const warten = this._warteschlange;
    this._warteschlange = [];
    if (!this.karte) return;
    for (const f of warten) f();
  }

  themaSetzen(thema) {
    if (this.ersatz) return;
    if (!this.karte) return;
    this.thema = thema;
    this.bereit = false;
    this.karte.setStyle(STIL[thema] || STIL.hell);
    this.karte.once('styledata', () => {
      this.bereit = true;
      deutschBeschriften(this.karte);
      toenen(this.karte, thema);
      this.zeichnen();
    });
  }

  /** punkte: [{ id, lat, lon, name, foto, offen }] */
  setzePunkte(punkte) {
    this.punkte = (punkte || []).filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon));
    if (this.ersatz) { this.ersatz.setzePunkte(this.punkte); return; }
    if (!this.beruehrt) this.#aufPunkteFassen();
    this.zeichnen();
    requestAnimationFrame(() => this.#sichtPruefen());
  }

  waehle(id, { fliegen = false } = {}) {
    this.gewaehlt = id;
    if (this.ersatz) { this.ersatz.waehle(id); return; }
    this.zeichnen();
    if (fliegen && id) {
      const p = this.punkte.find((x) => x.id === id);
      if (p) this.#spaeter(() => this.karte.easeTo({ center: [p.lon, p.lat], zoom: Math.max(this.karte.getZoom(), 14.5), duration: 500 }));
    }
  }

  zeigeIch(ort) {
    this.ich = ort || null;
    if (this.ersatz) { this.ersatz.zeigeIch(ort); return; }
    if (!this.karte) return;
    if (this.ichMarker) { this.ichMarker.remove(); this.ichMarker = null; }
    if (!ort) return;
    this.ichMarker = new maplibregl.Marker({
      element: h('div', { class: 'ich-punkt', 'aria-label': 'Mein Standort' }),
      pitchAlignment: 'map'
    }).setLngLat([ort.lon, ort.lat]).addTo(this.karte);
  }

  flieg(ort, zoom = 13.5) {
    if (this.ersatz) return;
    if (!this.karte || !ort) return;
    this.#spaeter(() => this.karte.flyTo({ center: [ort.lon, ort.lat], zoom, duration: 800, essential: true }));
  }

  passeAn(punkte, pad) {
    if (this.ersatz) return;
    if (!this.karte || !punkte?.length) return;
    this.#spaeter(() => {
      const b = new maplibregl.LngLatBounds();
      for (const p of punkte) b.extend([p.lon, p.lat]);
      this.karte.fitBounds(b, { padding: pad || 64, maxZoom: 14.5, duration: 600 });
    });
  }

  ortWaehlenStarten() {
    if (this.ersatz) { this.ersatz.ortWaehlenStarten(); return; }
    this.ortWaehlen = true;
    this.halter.style.cursor = 'crosshair';
  }

  #leeren() {
    for (const m of this.marker) m.remove();
    this.marker = [];
  }

  /** Zeichnet Marker neu und fasst nahe Punkte zusammen. */
  zeichnen() {
    if (this.ersatz) { this.ersatz.zeichnen(); return; }
    if (!this.karte || !this.bereit) return;
    this.#leeren();
    if (!this.punkte.length) return;

    const sicht = this.karte.getBounds();
    const zellen = new Map();

    for (const p of this.punkte) {
      if (!sicht.contains([p.lon, p.lat])) continue;
      const px = this.karte.project([p.lon, p.lat]);
      const zelle = `${Math.floor(px.x / RASTER_X)}:${Math.floor(px.y / RASTER_Y)}`;
      if (!zellen.has(zelle)) zellen.set(zelle, []);
      zellen.get(zelle).push({ ...p, px });
    }

    // Zweite Runde: was sich trotz Gitter noch ueberlappt, kommt zusammen.
    const gruppen = [...zellen.values()];
    let wieder = true;
    while (wieder) {
      wieder = false;
      aussen:
      for (let i = 0; i < gruppen.length; i++) {
        for (let k = i + 1; k < gruppen.length; k++) {
          if (naehe(mitte(gruppen[i]), mitte(gruppen[k])) < 1) {
            gruppen[i] = gruppen[i].concat(gruppen[k]);
            gruppen.splice(k, 1);
            wieder = true;
            break aussen;
          }
        }
      }
    }

    for (const gruppe of gruppen) {
      // Gewählter Punkt bleibt immer einzeln sichtbar.
      const gewaehltDrin = gruppe.find((p) => p.id === this.gewaehlt);
      if (gruppe.length === 1 || gewaehltDrin) {
        const einzeln = gewaehltDrin ? [gewaehltDrin] : gruppe;
        const rest = gewaehltDrin ? gruppe.filter((p) => p !== gewaehltDrin) : [];
        for (const p of einzeln) this.#truckMarker(p);
        if (rest.length === 1) this.#truckMarker(rest[0]);
        else if (rest.length > 1) this.#haufen(rest);
      } else {
        this.#haufen(gruppe);
      }
    }
  }

  /**
   * Ein Truck auf der Karte. Statt eines Bildpunktes steht der Name da:
   * ein graues Kreislein sagt niemandem, was dort kocht.
   */
  #truckMarker(p) {
    const el = h('button', {
      class: `marker${p.offen ? ' ist-offen' : ''}`, type: 'button',
      'aria-label': `${p.name}${p.offen ? ', offen' : ', geschlossen'}`,
      'aria-current': p.id === this.gewaehlt ? 'true' : null,
      onclick: (e) => { e.stopPropagation(); this.aufTruck(p.id); }
    },
      p.offen ? h('span', { class: 'marker-punkt', 'aria-hidden': 'true' }) : null,
      p.foto ? h('img', { class: 'marker-bild', src: p.foto, alt: '', loading: 'lazy', decoding: 'async' }) : null,
      h('span', { class: 'marker-name', text: p.name })
    );

    this.marker.push(
      new maplibregl.Marker({ element: el, anchor: 'center' })
        .setLngLat([p.lon, p.lat]).addTo(this.karte)
    );
  }

  #haufen(gruppe) {
    // Mitte in Bildpunkten, damit Zeichenort und Pruefabstand uebereinstimmen.
    const m = mitte(gruppe);
    const { lat, lng: lon } = this.karte.unproject([m.x, m.y]);
    const offen = gruppe.filter((p) => p.offen).length;
    const el = h('button', {
      class: 'haufen', type: 'button',
      'aria-label': `${gruppe.length} Trucks${offen ? `, ${offen} offen` : ''}, zum Vergrössern`,
      text: String(gruppe.length),
      onclick: (e) => {
        e.stopPropagation();
        const b = new maplibregl.LngLatBounds();
        for (const p of gruppe) b.extend([p.lon, p.lat]);
        if (gruppe.every((p) => p.lat === gruppe[0].lat && p.lon === gruppe[0].lon)) {
          this.karte.easeTo({ center: [lon, lat], zoom: this.karte.getZoom() + 2, duration: 420 });
        } else {
          this.karte.fitBounds(b, { padding: 80, maxZoom: 17, duration: 480 });
        }
      }
    });
    this.marker.push(
      new maplibregl.Marker({ element: el, anchor: 'center' }).setLngLat([lon, lat]).addTo(this.karte)
    );
  }

  weg() {
    this.beobachter?.disconnect();
    this.beobachter = null;
    if (this.ersatz) { this.ersatz.weg(); this.ersatz = null; }
    this.#leeren();
    if (this.ichMarker) this.ichMarker.remove();
    if (this.karte) this.karte.remove();
    this.karte = null;
  }
}

/**
 * Entfernt eine Karte, ohne dass abgebrochene Kachel-Anfragen als Fehler
 * in der Konsole landen. MapLibre bricht laufende Anfragen beim Entfernen ab.
 */
/**
 * Nimmt MapLibre das eigene Melden ab. Abgebrochene Kachel-Anfragen und
 * fehlende Kacheln sind kein Fehler fuer den Benutzer.
 */
function fehlerStillLegen(karte) {
  karte.on('error', (e) => {
    const f = e?.error;
    if (!f || f.name === 'AbortError' || f.status === 404) return;
    console.warn('Karte:', f.message || f);
  });
}

export function karteWeg(karte) {
  if (!karte) return;
  let weg = false;
  const raus = () => {
    if (weg) return;
    weg = true;
    try { karte.remove(); } catch { /* schon weg */ }
  };
  // Eine Karte, die noch Kacheln holt, bricht die Anfragen beim Entfernen
  // ab und meldet das in der Konsole. Darum erst entfernen, wenn sie ruht.
  try {
    if (karte.loaded && karte.loaded() && !karte.isMoving()) raus();
    else {
      karte.once('idle', raus);
      setTimeout(raus, 4000);
    }
  } catch { raus(); }
}

/** Kleine Karte ohne Bedienung, für Portal und Truck-Seite. */
export function miniKarte(halter, { lat, lon, thema = 'hell', zoom = 14.5, foto = null }) {
  if (!mlVorhanden() || !Number.isFinite(lat) || !Number.isFinite(lon)) {
    halter.append(h('div', { class: 'leer klein gedimmt', text: 'Karte nicht verfuegbar' }));
    return null;
  }
  const karte = new maplibregl.Map({
    container: halter,
    style: STIL[thema] || STIL.hell,
    center: [lon, lat],
    zoom,
    interactive: false,
    attributionControl: false
  });
  fehlerStillLegen(karte);
  // Kommt die Karte nicht, bleibt sonst eine leere graue Flaeche stehen.
  // Adresse und Route-Knopf darunter genuegen, also faellt sie weg.
  const uhr = setTimeout(() => {
    if (!karte.loaded || !karte.loaded()) { try { karte.remove(); } catch { /* egal */ } halter.remove(); }
  }, 7000);
  karte.on('styledata', () => clearTimeout(uhr));
  karte.on('load', () => {
    clearTimeout(uhr);
    // Auf der Truck-Seite ist klar, wer da steht: ein Punkt genuegt.
    const pin = h('div', { class: 'steh-punkt' },
      foto ? h('img', { src: foto, alt: '' }) : null
    );
    new maplibregl.Marker({ element: pin, anchor: 'center' })
      .setLngLat([lon, lat]).addTo(karte);
  });
  return karte;
}

/** Karte zum Ort wählen, in einem Fenster. */
export function wahlKarte(halter, { lat, lon, thema = 'hell', aufWahl }) {
  if (!mlVorhanden()) {
    halter.append(h('div', { class: 'leer klein gedimmt', text: 'Karte nicht verfuegbar' }));
    return null;
  }
  const karte = new maplibregl.Map({
    container: halter,
    style: STIL[thema] || STIL.hell,
    center: [lon ?? SCHWEIZ.lon, lat ?? SCHWEIZ.lat],
    zoom: Number.isFinite(lat) ? 14 : SCHWEIZ.zoom,
    minZoom: 6, maxZoom: 19, maxBounds: GRENZEN,
    attributionControl: { compact: true },
    dragRotate: false
  });
  fehlerStillLegen(karte);
  let marker = null;
  const setzen = (ort) => {
    if (marker) marker.remove();
    marker = new maplibregl.Marker({
      element: h('div', { class: 'steh-punkt' }),
      anchor: 'center'
    }).setLngLat([ort.lon, ort.lat]).addTo(karte);
    aufWahl(ort);
  };
  karte.on('load', () => { if (Number.isFinite(lat)) setzen({ lat, lon }); });
  karte.on('click', (e) => setzen({ lat: e.lngLat.lat, lon: e.lngLat.lng }));
  return { karte, setzen };
}

/** Route in einer fremden Karten-App oeffnen. */
export function routeUrl({ lat, lon, adresse }) {
  // Lieber die Adresse als die Koordinaten: Der Kartendienst zeigt sonst
  // seine eigene Umschreibung des Punktes, und die kann ganz anders heissen
  // als das, was in der App steht. Das verunsichert zu Recht.
  const hatAdresse = typeof adresse === 'string' && /\b\d{4}\b/.test(adresse);
  const ziel = hatAdresse
    ? adresse
    : (Number.isFinite(lat) && Number.isFinite(lon) ? `${lat},${lon}` : '');
  if (!ziel) return 'https://www.google.com/maps';
  const ist_apple = /iPad|iPhone|iPod|Macintosh/.test(navigator.userAgent);
  return ist_apple
    ? `https://maps.apple.com/?daddr=${encodeURIComponent(ziel)}&dirflg=w`
    : `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(ziel)}&travelmode=walking`;
}

export { esc, zeichen };
