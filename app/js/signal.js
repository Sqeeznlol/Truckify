// Ton und Vibration, wenn im Truck-Portal eine neue Bestellung eintrifft.
//
// Ein Truck steht im Lärm und schaut nicht dauernd aufs Telefon. Push
// gibt es noch nicht, darum wenigstens ein Signal, solange das Portal
// offen ist. Der Ton wird gerechnet, keine Datei: das spart einen
// Download und klingt auf jedem Gerät gleich.

let klang = null;

/** Darf hörbar sein? Der Truck kann es im Portal abschalten. */
export function tonAn() {
  try { return localStorage.getItem('truckify.ton') !== 'aus'; }
  catch { return true; }
}

export function tonSetzen(an) {
  try { localStorage.setItem('truckify.ton', an ? 'an' : 'aus'); }
  catch { /* ohne Speicher bleibt es bei an */ }
}

/**
 * Zwei kurze Töne. Browser erlauben Ton erst nach einer Berührung der
 * Seite; vorher wirft das hier und wird still verschluckt.
 */
export function signalGeben() {
  if (navigator.vibrate) {
    try { navigator.vibrate([120, 80, 120]); } catch { /* egal */ }
  }
  if (!tonAn()) return;
  try {
    const Ton = window.AudioContext || window.webkitAudioContext;
    if (!Ton) return;
    klang = klang || new Ton();
    if (klang.state === 'suspended') klang.resume();
    const jetzt = klang.currentTime;
    for (const [start, hoehe] of [[0, 880], [0.18, 1175]]) {
      const o = klang.createOscillator();
      const v = klang.createGain();
      o.type = 'sine';
      o.frequency.value = hoehe;
      // Weich ein und aus, sonst knackt es.
      v.gain.setValueAtTime(0.0001, jetzt + start);
      v.gain.exponentialRampToValueAtTime(0.22, jetzt + start + 0.02);
      v.gain.exponentialRampToValueAtTime(0.0001, jetzt + start + 0.15);
      o.connect(v).connect(klang.destination);
      o.start(jetzt + start);
      o.stop(jetzt + start + 0.16);
    }
  } catch { /* kein Ton, dann eben nicht */ }
}

// Welche Bestellungen schon bekannt sind. Beim ersten Zeichnen wird nur
// gemerkt, nicht gemeldet: sonst piepst es beim Öffnen des Portals.
let bekannt = null;

/** Meldet, wenn seit dem letzten Aufruf eine neue Bestellung dazukam. */
export function neueBestellungPruefen(bestellungen) {
  const neue = bestellungen.filter((b) => b.status === 'neu').map((b) => b.id);
  if (bekannt === null) { bekannt = new Set(neue); return false; }
  const dazu = neue.filter((id) => !bekannt.has(id));
  bekannt = new Set(neue);
  if (!dazu.length) return false;
  signalGeben();
  return true;
}

/** Beim Wechsel des Trucks oder beim Abmelden zurücksetzen. */
export function signalZuruecksetzen() {
  bekannt = null;
}
