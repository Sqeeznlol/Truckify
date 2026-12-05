// Ersatzkarte ohne Kacheln.
//
// Die Strassenkarte braucht Kacheln von einer fremden Adresse. Ohne Netz,
// und ueberall dort, wo fremde Adressen gesperrt sind, kommt sie nicht.
// Dann bleibt diese Karte: der Umriss der Schweiz, ein paar Staedte zur
// Orientierung und die Trucks darauf. Sie steckt ganz in der App, laedt
// nichts nach und kennt keinen Zoom.

import { h } from './core.js';

// Umriss der Schweiz, auf 190 Punkte vereinfacht, in Mercator gerechnet
// und auf 1000 Einheiten Breite gelegt.
const UMRISS = 'M382.5 86.6L398.5 83.3L468.6 81.0L474.0 74.2L493.5 60.9L512.1 63.7L545.9 76.7L555.1 64.0L564.5 56.8L573.8 61.0L577.0 70.8L588.6 52.9L586.8 48.0L584.4 45.8L571.4 45.6L564.1 51.7L554.7 52.6L540.9 42.3L539.4 33.9L555.5 11.3L574.7 0.0L595.8 2.9L612.0 15.0L611.9 32.0L608.8 36.3L626.4 41.2L620.3 29.4L628.4 23.4L638.8 35.6L646.9 51.2L656.1 50.6L671.8 40.9L680.1 38.8L728.4 47.4L796.0 87.5L794.0 98.9L796.2 103.7L802.1 111.2L815.2 115.3L818.9 137.5L804.5 146.6L779.4 193.8L777.8 205.3L784.0 231.2L775.6 245.1L791.1 241.0L864.3 256.4L868.2 263.6L863.8 275.8L865.2 283.4L916.1 312.2L929.6 310.0L943.0 303.0L961.2 285.2L970.1 265.3L980.5 263.4L1000.0 285.0L990.8 340.4L996.0 381.4L999.4 386.7L996.1 408.5L991.3 412.6L959.4 407.8L946.6 398.2L948.0 385.8L943.5 380.1L918.2 389.3L903.0 412.3L901.8 441.5L925.9 460.4L931.1 498.1L930.0 503.0L921.5 512.0L908.0 514.8L890.7 492.0L887.9 478.2L890.1 470.8L880.8 463.9L870.8 462.7L850.5 470.6L841.1 475.8L827.3 489.8L799.4 490.3L786.0 483.0L772.1 462.1L771.3 434.0L753.1 422.7L734.6 425.1L725.9 441.8L726.6 446.6L733.1 450.8L736.5 473.6L735.2 481.9L723.4 511.5L710.6 527.9L702.6 531.5L689.1 546.5L678.6 566.8L669.9 593.6L676.2 605.5L685.4 609.2L689.6 617.2L678.8 636.7L670.3 639.3L659.8 634.3L647.6 599.1L629.3 588.7L630.2 575.0L638.2 565.6L632.2 554.3L614.7 546.5L604.5 552.9L586.1 546.7L548.0 506.6L545.5 492.1L552.6 464.6L551.2 440.5L546.0 436.9L530.3 440.0L516.4 450.0L480.4 512.9L484.7 527.4L482.4 537.4L451.4 582.4L443.5 586.1L429.8 586.9L423.3 592.2L417.6 610.8L392.7 606.6L371.5 591.1L347.0 590.9L315.3 611.8L294.7 609.3L270.0 623.5L250.3 622.1L236.7 606.7L229.6 585.3L180.5 537.9L184.7 448.3L147.2 436.7L119.9 438.7L72.4 459.1L60.9 471.7L57.0 482.1L61.0 484.3L67.2 501.5L61.4 515.4L40.7 536.1L6.3 538.2L0.0 517.3L13.7 508.0L20.5 505.1L25.3 506.4L33.0 501.9L30.5 490.1L42.2 466.9L39.9 460.9L22.8 448.8L37.0 412.4L35.8 395.1L66.6 366.3L85.6 356.1L103.3 342.0L108.5 333.2L105.9 315.7L108.9 297.5L123.9 272.9L148.6 262.4L161.8 243.0L195.0 210.1L192.8 207.3L222.0 168.8L228.4 144.9L201.7 146.5L226.2 101.7L233.8 98.2L260.7 101.1L267.7 118.5L282.9 126.7L296.5 120.3L312.9 122.9L320.2 118.7L338.2 102.4L338.6 85.1L349.2 79.3L351.5 74.1L377.4 65.9L376.5 75.8L365.7 80.8L382.5 86.6Z';
const BREIT = 1000;
const HOCH = 639.31;
// Die Ecken desselben Ausschnitts, in Grad und in Mercator-Hoehe.
const LON0 = 5.968055;
const LON1 = 10.488913;
const MY0 = 51.68060275181117;
const MY1 = 54.570821716793674;

const mercY = (lat) => (180 / Math.PI) * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI / 180) / 2));

/** Grad zu Bildkoordinaten im Massstab des Umrisses. */
export function nachBild(lat, lon) {
  return {
    x: ((lon - LON0) / (LON1 - LON0)) * BREIT,
    y: ((MY1 - mercY(lat)) / (MY1 - MY0)) * HOCH
  };
}

/** Bildkoordinaten zurueck zu Grad. */
export function ausBild(x, y) {
  const lon = LON0 + (x / BREIT) * (LON1 - LON0);
  const my = MY1 - (y / HOCH) * (MY1 - MY0);
  const lat = (180 / Math.PI) * (2 * Math.atan(Math.exp((my * Math.PI) / 180)) - Math.PI / 2);
  return { lat, lon };
}

// Nur so viele Staedte, dass man sich zurechtfindet.
const STAEDTE = [
  ['Basel', 47.5596, 7.5886], ['Zürich', 47.3769, 8.5417], ['St. Gallen', 47.4245, 9.3767],
  ['Bern', 46.9480, 7.4474], ['Luzern', 47.0502, 8.3093], ['Chur', 46.8508, 9.5320],
  ['Lausanne', 46.5197, 6.6323], ['Genf', 46.2044, 6.1432], ['Sion', 46.2331, 7.3606],
  ['Lugano', 46.0037, 8.9511]
];

const NS = 'http://www.w3.org/2000/svg';
const s = (name, attr = {}) => {
  const el = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attr)) el.setAttribute(k, v);
  return el;
};

export function ersatzKarte(halter, { aufTruck, aufOrt, aufLeer } = {}) {
  const aussen = h('div', { class: 'ersatz-karte' });
  // Das Panel auf dem Desktop und das Blatt auf dem Handy liegen ueber der
  // Karte. Die innere Flaeche laesst ihnen Platz, damit nichts Wichtiges
  // darunter verschwindet.
  const flaeche = h('div', { class: 'ersatz-innen' });
  const svg = s('svg', { viewBox: `0 0 ${BREIT} ${HOCH}`, preserveAspectRatio: 'xMidYMid meet' });
  svg.append(s('path', { class: 'ersatz-land', d: UMRISS }));
  const stadtGruppe = s('g', { class: 'ersatz-staedte' });
  svg.append(stadtGruppe);
  flaeche.append(svg);
  const marker = h('div', { class: 'ersatz-marker' });
  flaeche.append(marker);
  aussen.append(flaeche);
  halter.append(aussen);

  let punkte = [];
  let gewaehlt = null;
  let ich = null;
  let ortWaehlen = false;
  let offenerHaufen = null;

  // Wo das SVG wirklich liegt: es wird eingepasst, also bleibt links und
  // rechts oder oben und unten Platz. Die Marker brauchen diese Zahlen.
  const lage = () => {
    const b = flaeche.getBoundingClientRect();
    const skala = Math.min(b.width / BREIT, b.height / HOCH) || 1;
    return { skala, links: (b.width - BREIT * skala) / 2, oben: (b.height - HOCH * skala) / 2 };
  };

  const staedteZeichnen = (skala) => {
    stadtGruppe.replaceChildren();
    // Schrift und Punkte sollen auf dem Schirm immer gleich gross sein,
    // egal wie stark das Bild eingepasst wurde.
    const k = skala || 1;
    const gr = Math.max(10, Math.min(44, 11 / k));
    for (const [name, lat, lon] of STAEDTE) {
      const { x, y } = nachBild(lat, lon);
      stadtGruppe.append(s('circle', { cx: x, cy: y, r: 2.5 / k }));
      const t = s('text', { x: x + 5 / k, y: y + gr * 0.35, 'font-size': gr });
      t.textContent = name;
      stadtGruppe.append(t);
    }
  };

  const truckKnopf = (p, px, py) => {
    const knopf = h('button', {
      class: `ersatz-punkt${gewaehlt === p.id ? ' ist-gewaehlt' : ''}`,
      type: 'button', title: p.name || '', 'aria-label': p.name || 'Truck',
      style: `left:${px}px;top:${py}px`
    });
    if (p.foto) knopf.append(h('img', { src: p.foto, alt: '' }));
    knopf.addEventListener('click', (e) => { e.stopPropagation(); aufTruck?.(p.id); });
    return knopf;
  };

  const zeichnen = () => {
    const { skala, links, oben } = lage();
    staedteZeichnen(skala);
    marker.replaceChildren();

    // Ohne Zoom liegen nahe Trucks uebereinander. Sie bekommen darum eine
    // Zahl, und ein Tipp darauf legt sie in einen Ring auseinander.
    // Nach Abstand gruppieren, nicht nach einem Raster: zwei Zellen
    // nebeneinander ergaeben sonst zwei Haufen, die sich ueberlappen.
    const NAH = 46;
    const gruppen = [];
    for (const p of punkte) {
      if (!Number.isFinite(p.lat) || !Number.isFinite(p.lon)) continue;
      const { x, y } = nachBild(p.lat, p.lon);
      const px = links + x * skala;
      const py = oben + y * skala;
      const g = gruppen.find((gr) => Math.hypot(gr.x - px, gr.y - py) < NAH);
      if (g) {
        g.liste.push({ p, px, py });
        g.x = g.liste.reduce((su, e) => su + e.px, 0) / g.liste.length;
        g.y = g.liste.reduce((su, e) => su + e.py, 0) / g.liste.length;
      } else {
        gruppen.push({ x: px, y: py, schluessel: p.id, liste: [{ p, px, py }] });
      }
    }

    for (const { schluessel, liste } of gruppen) {
      if (liste.length === 1) { marker.append(truckKnopf(liste[0].p, liste[0].px, liste[0].py)); continue; }
      const mx = liste.reduce((su, e) => su + e.px, 0) / liste.length;
      const my = liste.reduce((su, e) => su + e.py, 0) / liste.length;
      /* eslint-disable-next-line no-loop-func */
      if (offenerHaufen === schluessel) {
        const r = Math.max(32, liste.length * 7);
        liste.forEach((e, i) => {
          const w = (i / liste.length) * 2 * Math.PI - Math.PI / 2;
          marker.append(truckKnopf(e.p, mx + Math.cos(w) * r, my + Math.sin(w) * r));
        });
        continue;
      }
      const haufen = h('button', {
        class: 'ersatz-haufen', type: 'button',
        'aria-label': `${liste.length} Trucks, zum Auseinanderlegen tippen`,
        style: `left:${mx}px;top:${my}px`
      }, String(liste.length));
      haufen.addEventListener('click', (e) => { e.stopPropagation(); offenerHaufen = schluessel; zeichnen(); });
      marker.append(haufen);
    }

    if (ich) {
      const { x, y } = nachBild(ich.lat, ich.lon);
      marker.append(h('div', {
        class: 'ersatz-ich', style: `left:${links + x * skala}px;top:${oben + y * skala}px`
      }));
    }
  };

  flaeche.addEventListener('click', (e) => {
    if (offenerHaufen) { offenerHaufen = null; zeichnen(); }
    if (!ortWaehlen) { aufLeer?.(); return; }
    const b = flaeche.getBoundingClientRect();
    const { skala, links, oben } = lage();
    const x = (e.clientX - b.left - links) / skala;
    const y = (e.clientY - b.top - oben) / skala;
    ortWaehlen = false;
    aussen.classList.remove('waehlt');
    aufOrt?.(ausBild(x, y));
  });

  const beiGroesse = () => zeichnen();
  addEventListener('resize', beiGroesse);

  zeichnen();

  return {
    ersatz: true,
    setzePunkte(neu) { punkte = Array.isArray(neu) ? neu : []; zeichnen(); },
    waehle(id) { gewaehlt = id || null; zeichnen(); },
    zeigeIch(ort) { ich = ort && Number.isFinite(ort.lat) ? ort : null; zeichnen(); },
    flieg() {},
    passeAn() {},
    themaSetzen() {},
    zeichnen,
    ortWaehlenStarten() { ortWaehlen = true; aussen.classList.add('waehlt'); },
    weg() { removeEventListener('resize', beiGroesse); aussen.remove(); }
  };
}
