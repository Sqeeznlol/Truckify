// Mehrere Plaetze auf einmal erfassen.
//
// Baugesuche werden von den Gemeinden als Liste veroeffentlicht. Diese
// Listen lassen sich kopieren. Hier wird daraus halb automatisch eine
// Liste von Plaetzen: die App liest Adresse, Art, Personen und Strom,
// sucht den Ort und setzt den Punkt in die Ortsmitte. Den genauen Punkt
// zieht der Betreiber danach je Platz auf der Karte nach.
//
// Halb automatisch heisst: die App raet, der Mensch bestaetigt.

import { SPOT_ARTEN } from './data.js';

const ART_WORTE = {
  baustelle: 'baustelle',
  bau: 'baustelle',
  baugesuch: 'baustelle',
  zwischennutzung: 'zwischennutzung',
  zwischen: 'zwischennutzung',
  event: 'event',
  anlass: 'event',
  gewerbe: 'gewerbe',
  firma: 'gewerbe'
};

/** Ein Trenner: Strichpunkt, senkrechter Strich oder Tabulator. */
const TRENNER = /\s*[;|\t]\s*/;

/**
 * Liest den eingefuegten Text und gibt je Zeile einen Vorschlag.
 * Nichts wird hier gespeichert. Zeilen mit # am Anfang sind Notizen.
 */
export function platzZeilenLesen(text) {
  const zeilen = String(text || '').split(/\r?\n/);
  const liste = [];

  for (const roh of zeilen) {
    const zeile = roh.trim();
    if (!zeile || zeile.startsWith('#')) continue;

    const teile = zeile.split(TRENNER).map((t) => t.trim()).filter(Boolean);
    const adresse = (teile.shift() || '').slice(0, 160);
    if (adresse.length < 5) {
      liste.push({ adresse: zeile.slice(0, 160), fehler: 'Adresse zu kurz' });
      continue;
    }

    let art = 'baustelle';
    let personen = 0;
    let strom = false;

    for (const t of teile) {
      const klein = t.toLowerCase();
      if (/^kein/.test(klein) && klein.includes('strom')) { strom = false; continue; }
      if (klein.includes('strom')) { strom = true; continue; }
      const zahl = klein.match(/\d+/);
      if (zahl && !ART_WORTE[klein]) { personen = Math.min(5000, Number(zahl[0])); continue; }
      for (const [wort, wert] of Object.entries(ART_WORTE)) {
        if (klein.startsWith(wort)) { art = wert; break; }
      }
    }

    if (!SPOT_ARTEN[art]) art = 'baustelle';

    // Ort suchen: zuerst die Postleitzahl, sonst der Teil nach dem
    // letzten Komma.
    const plz = adresse.match(/\b(\d{4})\b/);
    const nachKomma = adresse.includes(',') ? adresse.split(',').pop().trim() : '';
    const suche = plz ? plz[1] : nachKomma.replace(/\b\d{4}\b/, '').trim();

    liste.push({ adresse, art, personen, strom, suche });
  }

  return liste;
}

/**
 * Sucht zu jedem Vorschlag den Ort und haengt lat und lon an. Ohne
 * Treffer bleibt der Platz liegen, er wird nicht geraten.
 */
export async function plaetzeOrten(liste, orteSuchen) {
  const fertig = [];
  for (const p of liste) {
    if (p.fehler) { fertig.push(p); continue; }
    if (!p.suche) { fertig.push({ ...p, fehler: 'Kein Ort erkannt' }); continue; }
    let treffer = [];
    try { treffer = await orteSuchen(p.suche, 1); } catch { treffer = []; }
    if (!treffer.length) { fertig.push({ ...p, fehler: 'Ort nicht gefunden' }); continue; }
    fertig.push({ ...p, lat: treffer[0].lat, lon: treffer[0].lon, ort: treffer[0].name });
  }
  return fertig;
}
