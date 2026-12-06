// QR-Code ohne fremde Bibliothek. Byte-Modus, Fehlerkorrektur M, Version 1
// bis 10 (bis 213 Zeichen). Aufbau nach ISO/IEC 18004, Vorgehen wie bei
// Project Nayuki. Ergebnis ist ein quadratisches Feld aus true und false.

const ECC_M = 0; // Formatbits fuer M sind 00
// Pro Version: Anzahl Fehlerkorrektur-Bytes je Block und Anzahl Bloecke (M).
const ECC_PRO_BLOCK = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26];
const BLOECKE = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5];

function rohModule(v) {
  let r = (16 * v + 128) * v + 64;
  if (v >= 2) {
    const n = Math.floor(v / 7) + 2;
    r -= (25 * n - 10) * n - 55;
    if (v >= 7) r -= 36;
  }
  return r;
}
const datenBytes = (v) => Math.floor(rohModule(v) / 8) - ECC_PRO_BLOCK[v] * BLOECKE[v];

/* Reed-Solomon ueber GF(256) mit Polynom 0x11D */
function mal(x, y) {
  let z = 0;
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d);
    z ^= ((y >>> i) & 1) * x;
  }
  return z & 0xff;
}
function rsTeiler(grad) {
  const r = new Array(grad).fill(0);
  r[grad - 1] = 1;
  let wurzel = 1;
  for (let i = 0; i < grad; i++) {
    for (let j = 0; j < r.length; j++) {
      r[j] = mal(r[j], wurzel);
      if (j + 1 < r.length) r[j] ^= r[j + 1];
    }
    wurzel = mal(wurzel, 0x02);
  }
  return r;
}
function rsRest(daten, teiler) {
  const r = teiler.map(() => 0);
  for (const b of daten) {
    const f = b ^ r.shift();
    r.push(0);
    teiler.forEach((c, i) => { r[i] ^= mal(c, f); });
  }
  return r;
}

function ausrichtung(v) {
  if (v === 1) return [];
  const n = Math.floor(v / 7) + 2;
  const schritt = Math.ceil((v * 4 + 4) / (n * 2 - 2)) * 2;
  const r = [6];
  for (let p = v * 4 + 10; r.length < n; p -= schritt) r.splice(1, 0, p);
  return r;
}

/** Text zu einem Feld aus Modulen. Wirft, wenn der Text zu lang ist. */
export function qrModule(text) {
  const bytes = Array.from(new TextEncoder().encode(text));
  let v = 1;
  while (v <= 10 && 4 + (v < 10 ? 8 : 16) + bytes.length * 8 > datenBytes(v) * 8) v++;
  if (v > 10) throw new Error('Text zu lang für den QR-Code');

  // Bitfolge: Modus Byte, Laenge, Daten, Abschluss, Fuellbytes
  const bits = [];
  const schreib = (wert, n) => { for (let i = n - 1; i >= 0; i--) bits.push((wert >>> i) & 1); };
  schreib(0b0100, 4);
  schreib(bytes.length, v < 10 ? 8 : 16);
  for (const b of bytes) schreib(b, 8);
  const platz = datenBytes(v) * 8;
  schreib(0, Math.min(4, platz - bits.length));
  schreib(0, (8 - (bits.length % 8)) % 8);
  for (let f = 0xec; bits.length < platz; f ^= 0xec ^ 0x11) schreib(f, 8);
  const daten = [];
  for (let i = 0; i < bits.length; i += 8) daten.push(parseInt(bits.slice(i, i + 8).join(''), 2));

  // Bloecke mit Fehlerkorrektur, dann verschraenkt
  const anzahl = BLOECKE[v];
  const eccLaenge = ECC_PRO_BLOCK[v];
  const kurz = Math.floor(rohModule(v) / 8 / anzahl);
  const kurzeBloecke = anzahl - (Math.floor(rohModule(v) / 8) % anzahl);
  const teiler = rsTeiler(eccLaenge);
  const bloecke = [];
  for (let i = 0, k = 0; i < anzahl; i++) {
    const laenge = kurz - eccLaenge + (i < kurzeBloecke ? 0 : 1);
    const d = daten.slice(k, k + laenge);
    k += laenge;
    const ecc = rsRest(d, teiler);
    if (i < kurzeBloecke) d.push(0);
    bloecke.push(d.concat(ecc));
  }
  const folge = [];
  for (let i = 0; i < bloecke[0].length; i++) {
    bloecke.forEach((b, j) => {
      if (i !== kurz - eccLaenge || j >= kurzeBloecke) folge.push(b[i]);
    });
  }

  // Feld mit festen Mustern
  const groesse = v * 4 + 17;
  const feld = Array.from({ length: groesse }, () => new Array(groesse).fill(false));
  const fest = Array.from({ length: groesse }, () => new Array(groesse).fill(false));
  const setze = (x, y, an) => { feld[y][x] = an; fest[y][x] = true; };

  for (let i = 0; i < groesse; i++) { setze(6, i, i % 2 === 0); setze(i, 6, i % 2 === 0); }
  const finder = (cx, cy) => {
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const d = Math.max(Math.abs(dx), Math.abs(dy));
        const x = cx + dx; const y = cy + dy;
        if (x >= 0 && x < groesse && y >= 0 && y < groesse) setze(x, y, d !== 2 && d !== 4);
      }
    }
  };
  finder(3, 3); finder(groesse - 4, 3); finder(3, groesse - 4);
  const pos = ausrichtung(v);
  pos.forEach((a, i) => pos.forEach((b, j) => {
    if ((i === 0 && j === 0) || (i === 0 && j === pos.length - 1) || (i === pos.length - 1 && j === 0)) return;
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) setze(a + dx, b + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }
  }));

  const formatSetzen = (maske) => {
    const d = (ECC_M << 3) | maske;
    let r = d;
    for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
    const b = ((d << 10) | r) ^ 0x5412;
    const bit = (i) => ((b >>> i) & 1) !== 0;
    for (let i = 0; i <= 5; i++) setze(8, i, bit(i));
    setze(8, 7, bit(6)); setze(8, 8, bit(7)); setze(7, 8, bit(8));
    for (let i = 9; i < 15; i++) setze(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) setze(groesse - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) setze(8, groesse - 15 + i, bit(i));
    setze(8, groesse - 8, true);
  };
  formatSetzen(0); // reserviert die Felder

  if (v >= 7) {
    let r = v;
    for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1f25);
    const b = (v << 12) | r;
    for (let i = 0; i < 18; i++) {
      const an = ((b >>> i) & 1) !== 0;
      const a = groesse - 11 + (i % 3); const c = Math.floor(i / 3);
      setze(a, c, an); setze(c, a, an);
    }
  }

  // Daten im Zickzack von unten rechts
  let i = 0;
  for (let rechts = groesse - 1; rechts >= 1; rechts -= 2) {
    if (rechts === 6) rechts = 5;
    for (let vert = 0; vert < groesse; vert++) {
      for (let j = 0; j < 2; j++) {
        const x = rechts - j;
        const hoch = ((rechts + 1) & 2) === 0;
        const y = hoch ? groesse - 1 - vert : vert;
        if (!fest[y][x] && i < folge.length * 8) {
          feld[y][x] = ((folge[i >>> 3] >>> (7 - (i & 7))) & 1) !== 0;
          i++;
        }
      }
    }
  }

  const MASKEN = [
    (x, y) => (x + y) % 2 === 0,
    (x, y) => y % 2 === 0,
    (x) => x % 3 === 0,
    (x, y) => (x + y) % 3 === 0,
    (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
    (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
    (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
    (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0
  ];
  const maskieren = (m) => {
    for (let y = 0; y < groesse; y++) {
      for (let x = 0; x < groesse; x++) if (!fest[y][x] && MASKEN[m](x, y)) feld[y][x] = !feld[y][x];
    }
  };

  // Maske mit der kleinsten Strafe nach Norm waehlen
  const strafe = () => {
    let s = 0;
    const lauf = (zeile) => {
      let p = 0; let n = 1;
      for (let k = 1; k <= zeile.length; k++) {
        if (k < zeile.length && zeile[k] === zeile[k - 1]) n++;
        else { if (n >= 5) p += n - 2; n = 1; }
      }
      const t = zeile.map((b) => (b ? 1 : 0)).join('');
      for (const muster of ['10111010000', '00001011101']) {
        let ab = t.indexOf(muster);
        while (ab !== -1) { p += 40; ab = t.indexOf(muster, ab + 1); }
      }
      return p;
    };
    for (let y = 0; y < groesse; y++) s += lauf(feld[y]);
    for (let x = 0; x < groesse; x++) s += lauf(feld.map((z) => z[x]));
    for (let y = 0; y < groesse - 1; y++) {
      for (let x = 0; x < groesse - 1; x++) {
        const c = feld[y][x];
        if (c === feld[y][x + 1] && c === feld[y + 1][x] && c === feld[y + 1][x + 1]) s += 3;
      }
    }
    const dunkel = feld.flat().filter(Boolean).length;
    const total = groesse * groesse;
    s += Math.floor(Math.abs(dunkel * 20 - total * 10) / total) * 10;
    return s;
  };

  let beste = 0; let besteStrafe = Infinity;
  for (let m = 0; m < 8; m++) {
    maskieren(m); formatSetzen(m);
    const p = strafe();
    if (p < besteStrafe) { beste = m; besteStrafe = p; }
    maskieren(m);
  }
  maskieren(beste); formatSetzen(beste);
  return feld;
}

/** QR-Code als SVG-Text, mit Ruhezone von vier Modulen. */
export function qrSvg(text, { groesse = 256 } = {}) {
  const feld = qrModule(text);
  const n = feld.length + 8;
  let pfad = '';
  feld.forEach((zeile, y) => zeile.forEach((an, x) => { if (an) pfad += `M${x + 4} ${y + 4}h1v1h-1z`; }));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" width="${groesse}" height="${groesse}" shape-rendering="crispEdges" role="img" aria-label="QR-Code"><rect width="${n}" height="${n}" fill="#fff"/><path d="${pfad}" fill="#000"/></svg>`;
}
