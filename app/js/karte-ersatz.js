// Ersatzkarte: eine echte Landkarte der Schweiz, ganz in der App.
//
// Die Strassenkarte braucht Kacheln von einer fremden Adresse. Ohne Netz,
// und ueberall dort, wo fremde Adressen gesperrt sind, kommt sie nicht.
// Dann uebernimmt diese hier: Landesflaeche, Kantone, Seen, Fluesse und so
// viele Ortsnamen, wie der Ausschnitt vertraegt. Sie laedt eine einzige
// eigene Datei, und sie kann zoomen und schieben.

import { h } from './core.js';

// Der Ausschnitt der Kartendatei: 1000 Einheiten breit, eine Einheit
// entspricht ungefaehr 470 Metern.
const BREIT = 1000;
const HOCH = 639.31;
const LON0 = 5.968055;
const LON1 = 10.488913;
const MY0 = 51.68060275181117;
const MY1 = 54.570821716793674;

const mercY = (lat) => (180 / Math.PI) * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI / 180) / 2));

/** Grad zu Bildkoordinaten der Karte. */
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

// Die Kartendatei wird einmal geladen und von allen Karten geteilt.
let geladen = null;
function kartenDaten() {
  if (!geladen) {
    geladen = fetch('data/karte-ch.json')
      .then((a) => (a.ok ? a.json() : null))
      .catch(() => null);
  }
  return geladen;
}

// Ab welcher Einwohnerzahl ein Ort ueberhaupt in Frage kommt. Weiter
// draussen nur die grossen, sonst wird die Karte zum Buchstabenteppich.
const SCHWELLE = [[1.4, 25000], [2.5, 12000], [4, 4000], [6, 1200], [Infinity, 0]];
const schwelle = (sk) => SCHWELLE.find(([bis]) => sk <= bis)[1];

// Zwei Ortsnamen duerfen sich nicht nur nicht beruehren, sie brauchen Luft.
// Sonst draengen sich die Agglomerationsgemeinden um jede Stadt.
const abstand = (sk) => (sk <= 1.4 ? 72 : sk <= 2.5 ? 66 : sk <= 4 ? 60 : 54);

// Je groesser der Ort, desto groesser Punkt und Schrift. Drei klare Stufen,
// damit man auf einen Blick sieht, was eine Stadt ist und was ein Dorf.
const STUFE = (pop) =>
  // Eine grosse Stadt steht immer, auch wenn die naechste nahe liegt:
  // Winterthur neben Zuerich wegzulassen waere falsch.
  pop >= 50000 ? { gr: 15, gew: 660, r: 3.6, klein: false, immer: true }
    : pop >= 12000 ? { gr: 12.5, gew: 580, r: 2.6, klein: false }
      : { gr: 11, gew: 500, r: 2, klein: true };

// Naeher als etwa 50 Kilometer Bildbreite gibt diese Karte nichts mehr her:
// sie kennt keine Strassen. Ein leeres Bild waere schlechter als keines.
const SK_MAX = 8;
// Beim Einpassen hoert es frueher auf: diese Karte kennt keine Strassen,
// darum bleibt sie auf Regionsgroesse (rund 40 Kilometer Bildbreite).
// Naeher stuenden die Trucks auf einer leeren Flaeche.
const SK_AUTO = 3.2;
const NS = 'http://www.w3.org/2000/svg';
const s = (name, attr = {}) => {
  const el = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attr)) el.setAttribute(k, v);
  return el;
};

export function ersatzKarte(halter, { aufTruck, aufOrt, aufLeer, aufGezeichnet } = {}) {
  const aussen = h('div', { class: 'ersatz-karte' });

  const grund = s('svg', { class: 'ersatz-grund', 'aria-hidden': 'true' });
  const welt = s('rect', { class: 'ersatz-welt', x: -9000, y: -9000, width: 18000, height: 18000 });
  const pAusland = s('path', { class: 'ersatz-ausland' });
  const pLand = s('path', { class: 'ersatz-land' });
  const pKanton = s('path', { class: 'ersatz-kanton' });
  const pFluss = s('path', { class: 'ersatz-fluss' });
  const pSee = s('path', { class: 'ersatz-see' });
  const pGrenze = s('path', { class: 'ersatz-grenze' });
  grund.append(welt, pAusland, pLand, pKanton, pFluss, pSee, pGrenze);

  // Zweite Ebene fuer die Beschriftung: ohne viewBox rechnet sie in
  // Bildschirmpunkten, darum bleibt die Schrift beim Zoomen gleich gross.
  const schrift = s('svg', { class: 'ersatz-schrift', 'aria-hidden': 'true' });
  const marker = h('div', { class: 'ersatz-marker' });
  aussen.append(grund, schrift, marker);
  halter.append(aussen);

  let d = null;
  let punkte = [];
  let gewaehlt = null;
  let ich = null;
  let ortWaehlen = false;
  let offenerHaufen = null;
  // cx, cy: Bildpunkt in der Mitte. sk: Bildschirmpunkte je Einheit.
  const an = { cx: BREIT / 2, cy: HOCH / 2, sk: 0 };
  // Solange niemand geschoben oder gezoomt hat, wird der Ausschnitt bei
  // jeder Groessenaenderung neu eingepasst.
  let beruehrt = false;

  const masse = () => {
    const b = aussen.getBoundingClientRect();
    return { w: b.width || 1, hh: b.height || 1, links: b.left, oben: b.top };
  };

  // Panel und Blatt der App liegen ueber der Karte. Was wichtig ist, gehoert
  // in den Teil, der frei bleibt.
  const polster = ({ w, hh, links }) => (document.body.dataset.art === 'handy'
    ? { l: 16, r: 16, o: 16, u: Math.round(hh * 0.54) }
    : links > 100
      ? { l: 24, r: 24, o: 24, u: 24 }
      : { l: Math.min(584, w * 0.55), r: 24, o: 24, u: 24 });

  const skMin = () => {
    const m = masse();
    const p = polster(m);
    return Math.min(Math.max(80, m.w - p.l - p.r) / BREIT, Math.max(80, m.hh - p.o - p.u) / HOCH);
  };

  /** Mittelpunkt so setzen, dass ein Bildpunkt im freien Teil mittig liegt. */
  const mitteAuf = (x, y) => {
    const m = masse();
    const p = polster(m);
    an.cx = x - (p.l + (m.w - p.l - p.r) / 2 - m.w / 2) / an.sk;
    an.cy = y - (p.o + (m.hh - p.o - p.u) / 2 - m.hh / 2) / an.sk;
    grenzen();
  };

  const grenzen = () => {
    an.cx = Math.min(BREIT + 120, Math.max(-120, an.cx));
    an.cy = Math.min(HOCH + 120, Math.max(-120, an.cy));
  };

  /**
   * Ausschnitt setzen, solange niemand geschoben hat: auf die Trucks, wenn
   * welche da sind, sonst auf das ganze Land. Wer die App oeffnet, will
   * sehen, wo Essen steht, und nicht die Schweiz von oben.
   */
  const einpassen = () => {
    const bs = punkte
      .filter((t) => Number.isFinite(t.lat) && Number.isFinite(t.lon))
      .map((t) => nachBild(t.lat, t.lon));
    if (!bs.length) {
      an.sk = skMin();
      mitteAuf(BREIT / 2, HOCH / 2);
      return;
    }
    const x0 = Math.min(...bs.map((b) => b.x));
    const x1 = Math.max(...bs.map((b) => b.x));
    const y0 = Math.min(...bs.map((b) => b.y));
    const y1 = Math.max(...bs.map((b) => b.y));
    const m = masse();
    const p = polster(m);
    const vb = Math.max(80, m.w - p.l - p.r);
    const vh = Math.max(80, m.hh - p.o - p.u);
    // Mindestspanne, damit ein einzelner Truck nicht ins Nichts fuehrt.
    an.sk = Math.min(SK_AUTO, Math.max(skMin(),
      Math.min(vb / Math.max(60, (x1 - x0) * 1.3), vh / Math.max(40, (y1 - y0) * 1.3))));
    mitteAuf((x0 + x1) / 2, (y0 + y1) / 2);
  };

  const zuPx = (x, y, m) => ({ px: (x - an.cx) * an.sk + m.w / 2, py: (y - an.cy) * an.sk + m.hh / 2 });
  const zuBild = (px, py, m) => ({ x: an.cx + (px - m.w / 2) / an.sk, y: an.cy + (py - m.hh / 2) / an.sk });

  const zoomUm = (faktor, px, py) => {
    beruehrt = true;
    const m = masse();
    const vor = zuBild(px, py, m);
    an.sk = Math.min(SK_MAX, Math.max(skMin(), an.sk * faktor));
    const nach = zuBild(px, py, m);
    an.cx += vor.x - nach.x;
    an.cy += vor.y - nach.y;
    grenzen();
    plane();
  };

  /* ---------- Zeichnen ---------- */

  // Ein Truck auf der Karte traegt seinen Namen. Ein Kreislein ohne Namen
  // sagt niemandem, was dort kocht.
  const truckKnopf = (p, px, py) => {
    const knopf = h('button', {
      class: `ersatz-punkt${gewaehlt === p.id ? ' ist-gewaehlt' : ''}${p.offen ? ' ist-offen' : ''}`,
      type: 'button', title: p.name || '',
      'aria-label': `${p.name || 'Truck'}${p.offen ? ', offen' : ', geschlossen'}`,
      style: `left:${px}px;top:${py}px`
    });
    if (p.offen) knopf.append(h('span', { class: 'ersatz-punkt-offen', 'aria-hidden': 'true' }));
    if (p.foto) knopf.append(h('img', { src: p.foto, alt: '' }));
    knopf.append(h('span', { class: 'ersatz-punkt-name', text: p.name || 'Truck' }));
    knopf.addEventListener('click', (e) => { e.stopPropagation(); aufTruck?.(p.id); });
    return knopf;
  };

  const zeichnen = () => {
    if (!an.sk || !beruehrt) einpassen();
    const m = masse();
    const p = polster(m);
    const bw = m.w / an.sk;
    const bh = m.hh / an.sk;
    grund.setAttribute('viewBox', `${an.cx - bw / 2} ${an.cy - bh / 2} ${bw} ${bh}`);

    // Belegte Flaechen: dort kommt keine Beschriftung hin.
    const belegt = [];
    const frei = (a, b, c, e) => !belegt.some((r) => a < r[2] && c > r[0] && b < r[3] && e > r[1]);
    const nimm = (a, b, c, e) => belegt.push([a, b, c, e]);
    if (p.l > 24) nimm(-9e3, -9e3, p.l, 9e3);
    if (p.u > 24) nimm(-9e3, m.hh - p.u, 9e3, 9e3);

    // Trucks zuerst: sie sind der Grund, warum jemand hinschaut.
    marker.replaceChildren();
    // Ein Schildchen ist breiter als hoch, darum wird waagrecht
    // grosszuegiger zusammengefasst als senkrecht.
    const NAH_X = 116;
    const NAH_Y = 44;
    const gruppen = [];
    for (const t of punkte) {
      if (!Number.isFinite(t.lat) || !Number.isFinite(t.lon)) continue;
      const b = nachBild(t.lat, t.lon);
      const { px, py } = zuPx(b.x, b.y, m);
      const g = gruppen.find((gr) => Math.hypot((gr.x - px) / NAH_X, (gr.y - py) / NAH_Y) < 1);
      if (g) {
        g.liste.push({ p: t, px, py });
        g.x = g.liste.reduce((su, e) => su + e.px, 0) / g.liste.length;
        g.y = g.liste.reduce((su, e) => su + e.py, 0) / g.liste.length;
      } else {
        gruppen.push({ x: px, y: py, schluessel: t.id, liste: [{ p: t, px, py }] });
      }
    }
    for (const { schluessel, x: mx, y: my, liste } of gruppen) {
      if (liste.length === 1) {
        marker.append(truckKnopf(liste[0].p, liste[0].px, liste[0].py));
        nimm(liste[0].px - 58, liste[0].py - 34, liste[0].px + 58, liste[0].py + 6);
        continue;
      }
      if (offenerHaufen === schluessel) {
        const r = Math.max(62, liste.length * 13);
        liste.forEach((e, i) => {
          const w = (i / liste.length) * 2 * Math.PI - Math.PI / 2;
          const ax = mx + Math.cos(w) * r;
          const ay = my + Math.sin(w) * r;
          marker.append(truckKnopf(e.p, ax, ay));
          nimm(ax - 58, ay - 34, ax + 58, ay + 6);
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
      nimm(mx - 22, my - 22, mx + 22, my + 22);
    }

    if (ich) {
      const b = nachBild(ich.lat, ich.lon);
      const { px, py } = zuPx(b.x, b.y, m);
      marker.append(h('div', { class: 'ersatz-ich', style: `left:${px}px;top:${py}px` }));
      nimm(px - 14, py - 14, px + 14, py + 14);
    }

    /* ----- Beschriftung ----- */
    schrift.replaceChildren();
    if (!d) return;

    const luft = abstand(an.sk);
    const gesetzteOrte = [];
    const setzen = (text, bx, by, { gr, gew, r, klein, immer }, klasse) => {
      const { px, py } = zuPx(bx, by, m);
      if (r && !immer && gesetzteOrte.some((o) => Math.hypot(o.x - px, o.y - py) < luft)) return false;
      const breite = text.length * gr * 0.56;
      const hoehe = gr * 1.25;
      // Acht Lagen der Reihe nach, zuerst dicht am Punkt, dann weiter weg.
      // So bleibt auch eine Stadt beschriftet, auf der ein Truck steht.
      const ab = r + 4;
      const weit = r + 22;
      const lagen = [
        { x: px + ab, anker: 'start', y: py },
        { x: px - ab, anker: 'end', y: py },
        { x: px, anker: 'middle', y: py - r - hoehe * 0.55 },
        { x: px, anker: 'middle', y: py + r + hoehe * 0.55 },
        { x: px + weit, anker: 'start', y: py - weit },
        { x: px + weit, anker: 'start', y: py + weit },
        { x: px - weit, anker: 'end', y: py - weit },
        { x: px - weit, anker: 'end', y: py + weit }
      ];
      for (const lage of lagen) {
        const x0 = lage.anker === 'start' ? lage.x : lage.anker === 'end' ? lage.x - breite : lage.x - breite / 2;
        const x1 = x0 + breite;
        const y0 = lage.y - hoehe / 2;
        const y1 = lage.y + hoehe / 2;
        // Angeschnittene Namen sehen nach Fehler aus, darum ganz oder gar nicht.
        if (x0 < 2 || y0 < 2 || x1 > m.w - 2 || y1 > m.hh - 2) continue;
        if (!frei(x0 - 2, y0 - 1, x1 + 2, y1 + 1)) continue;
        nimm(x0 - 2, y0 - 1, x1 + 2, y1 + 1);
        if (r) { nimm(px - r - 1, py - r - 1, px + r + 1, py + r + 1); gesetzteOrte.push({ x: px, y: py }); }
        const g = s('g', { class: klasse + (klein ? ' ist-klein' : '') });
        if (r) g.append(s('circle', { cx: px, cy: py, r }));
        const t = s('text', {
          x: lage.x, y: lage.y + gr * 0.35, 'font-size': gr, 'font-weight': gew, 'text-anchor': lage.anker
        });
        t.textContent = text;
        g.append(t);
        schrift.append(g);
        return true;
      }
      return false;
    };

    const grenze = schwelle(an.sk);
    let gesetzt = 0;
    // Erst die grossen Staedte, dann die Seen, dann der Rest: so bekommt
    // immer das Wichtigere den Platz.
    for (const [name, x, y, pop] of d.orte) {
      if (pop < 50000) break;
      if (setzen(name, x, y, STUFE(pop), 'ersatz-ort')) gesetzt++;
    }
    if (an.sk > skMin() * 0.95) {
      for (const [name, x, y] of d.seenamen) {
        setzen(name, x, y, { gr: an.sk > 2.5 ? 12 : 11, gew: 500, r: 0 }, 'ersatz-wasser');
      }
    }
    for (const [name, x, y, pop] of d.orte) {
      if (pop >= 50000) continue;
      if (pop < grenze || gesetzt > 140) break;
      if (setzen(name, x, y, STUFE(pop), 'ersatz-ort')) gesetzt++;
    }

    // Die App prueft danach, ob noch ein Truck im Bild steht.
    aufGezeichnet?.();
  };

  // Beim Schieben und Zoomen nur einmal je Bild zeichnen.
  let geplant = false;
  const plane = () => {
    if (geplant) return;
    geplant = true;
    requestAnimationFrame(() => { geplant = false; zeichnen(); });
  };

  kartenDaten().then((neu) => {
    if (!neu) return;
    d = neu;
    pAusland.setAttribute('d', d.ausland);
    pLand.setAttribute('d', d.land);
    pGrenze.setAttribute('d', d.land);
    pKanton.setAttribute('d', d.kantone);
    pFluss.setAttribute('d', d.fluesse);
    pSee.setAttribute('d', d.seen);
    zeichnen();
  });

  /* ---------- Bedienung ---------- */

  const zeiger = new Map();
  let weg = 0;
  let pinch = 0;

  aussen.addEventListener('pointerdown', (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    zeiger.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (zeiger.size === 1) weg = 0;
    if (zeiger.size === 2) {
      const [a, b] = [...zeiger.values()];
      pinch = Math.hypot(a.x - b.x, a.y - b.y);
    }
  });

  aussen.addEventListener('pointermove', (e) => {
    const alt = zeiger.get(e.pointerId);
    if (!alt) return;
    const neu = { x: e.clientX, y: e.clientY };
    zeiger.set(e.pointerId, neu);
    if (zeiger.size === 1) {
      const dx = neu.x - alt.x;
      const dy = neu.y - alt.y;
      weg += Math.abs(dx) + Math.abs(dy);
      beruehrt = true;
      // Den Zeiger erst festhalten, wenn wirklich geschoben wird. Sonst
      // landet ein Tipp auf einem Truck bei der Karte statt beim Knopf.
      if (weg > 6 && !aussen.hasPointerCapture(e.pointerId)) {
        try { aussen.setPointerCapture(e.pointerId); } catch { /* egal */ }
      }
      an.cx -= dx / an.sk;
      an.cy -= dy / an.sk;
      grenzen();
      plane();
      return;
    }
    if (zeiger.size === 2) {
      const [a, b] = [...zeiger.values()];
      const jetzt = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch > 4 && jetzt > 4) {
        const m = masse();
        weg += 20;
        zoomUm(jetzt / pinch, (a.x + b.x) / 2 - m.links, (a.y + b.y) / 2 - m.oben);
      }
      pinch = jetzt;
    }
  });

  const loslassen = (e) => {
    zeiger.delete(e.pointerId);
    if (zeiger.size < 2) pinch = 0;
  };
  aussen.addEventListener('pointerup', loslassen);
  aussen.addEventListener('pointercancel', loslassen);

  aussen.addEventListener('wheel', (e) => {
    e.preventDefault();
    const m = masse();
    zoomUm(Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.04 : 0.0015)), e.clientX - m.links, e.clientY - m.oben);
  }, { passive: false });

  aussen.addEventListener('click', (e) => {
    // Nach dem Schieben ist der Zeiger nicht mehr dort, wo er losging.
    if (weg > 8) { weg = 0; return; }
    if (offenerHaufen) { offenerHaufen = null; zeichnen(); }
    if (!ortWaehlen) { aufLeer?.(); return; }
    const m = masse();
    const { x, y } = zuBild(e.clientX - m.links, e.clientY - m.oben, m);
    ortWaehlen = false;
    aussen.classList.remove('waehlt');
    aufOrt?.(ausBild(x, y));
  });

  const zoomKnopf = (zeichen, name, faktor) => {
    const k = h('button', { class: 'ersatz-zoom', type: 'button', 'aria-label': name, title: name }, zeichen);
    k.addEventListener('click', (e) => {
      e.stopPropagation();
      const m = masse();
      const p = polster(m);
      zoomUm(faktor, p.l + (m.w - p.l - p.r) / 2, p.o + (m.hh - p.o - p.u) / 2);
    });
    return k;
  };
  aussen.append(h('div', { class: 'ersatz-zoomleiste' },
    zoomKnopf('+', 'Naeher', 1.9), zoomKnopf('−', 'Weiter weg', 1 / 1.9)));

  // Woher die Karte kommt. GeoNames steht unter CC BY 4.0 und verlangt die
  // Nennung, Natural Earth ist gemeinfrei und wird der Ehrlichkeit halber
  // mitgenannt. Diese Zeile bleibt auf der Karte.
  aussen.append(h('div', { class: 'ersatz-quelle' },
    h('span', { text: 'Natural Earth · GeoNames (CC BY 4.0)' })));

  const beiGroesse = () => { if (beruehrt) an.sk = Math.max(an.sk, skMin()); plane(); };
  addEventListener('resize', beiGroesse);

  zeichnen();

  return {
    ersatz: true,
    setzePunkte(neu) { punkte = Array.isArray(neu) ? neu : []; plane(); },
    waehle(id) { gewaehlt = id || null; plane(); },
    zeigeIch(ort) { ich = ort && Number.isFinite(ort.lat) ? ort : null; plane(); },
    flieg(ort, zoom = 13.5) {
      if (!ort || !Number.isFinite(ort.lat)) return;
      beruehrt = true;
      // Dieselbe Zoomleiter wie bei der Strassenkarte, nur begrenzt: naeher
      // als ein Stadtbild gibt diese Karte nicht her.
      an.sk = Math.min(SK_MAX, Math.max(skMin(), 0.0032148 * 2 ** zoom));
      const b = nachBild(ort.lat, ort.lon);
      mitteAuf(b.x, b.y);
      plane();
    },
    passeAn(liste) {
      const gut = (liste || []).filter((t) => Number.isFinite(t.lat) && Number.isFinite(t.lon));
      if (!gut.length) return;
      beruehrt = true;
      const bs = gut.map((t) => nachBild(t.lat, t.lon));
      const x0 = Math.min(...bs.map((b) => b.x));
      const x1 = Math.max(...bs.map((b) => b.x));
      const y0 = Math.min(...bs.map((b) => b.y));
      const y1 = Math.max(...bs.map((b) => b.y));
      const m = masse();
      const p = polster(m);
      const vb = Math.max(80, m.w - p.l - p.r);
      const vh = Math.max(80, m.hh - p.o - p.u);
      an.sk = Math.min(SK_MAX, Math.max(skMin(), Math.min(vb / Math.max(40, x1 - x0), vh / Math.max(26, y1 - y0))));
      mitteAuf((x0 + x1) / 2, (y0 + y1) / 2);
      plane();
    },
    themaSetzen() {},
    zeichnen: plane,
    ortWaehlenStarten() { ortWaehlen = true; aussen.classList.add('waehlt'); },
    weg() { removeEventListener('resize', beiGroesse); aussen.remove(); }
  };
}
