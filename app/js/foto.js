// Bilder im Browser aufbereiten, bevor sie hochgeladen werden.
//
// Das Neuzeichnen auf eine Leinwand entfernt alle Zusatzangaben der
// Kamera, auch den Aufnahmeort. Gleichzeitig wird das Bild kleiner und
// immer ein JPEG. Hochgeladen wird nie die Datei des Geraets.

/** Laengste Kante des fertigen Bildes, in Bildpunkten. */
const MAX_KANTE = 1200;
/** Grenze fuer das fertige Bild. Dieselbe Grenze gilt in der Datenbank. */
const MAX_BYTES = 2 * 1024 * 1024;
/** Grenze fuer die gewaehlte Datei, damit nichts Riesiges geladen wird. */
const MAX_DATEI = 25 * 1024 * 1024;
const ERLAUBT = ['image/jpeg', 'image/png', 'image/webp'];

function fehler(text) {
  const e = new Error(text);
  e.code = 'ungueltig';
  return e;
}

/** Laedt die Datei als Bild, mit Rueckfall fuer aeltere Browser. */
async function laden(datei) {
  if (typeof createImageBitmap === 'function') {
    try { return await createImageBitmap(datei); } catch { /* Rueckfall */ }
  }
  const adresse = URL.createObjectURL(datei);
  try {
    return await new Promise((fertig, schief) => {
      const bild = new Image();
      bild.onload = () => fertig(bild);
      bild.onerror = () => schief(fehler('Das Bild konnte nicht gelesen werden'));
      bild.src = adresse;
    });
  } finally {
    setTimeout(() => URL.revokeObjectURL(adresse), 1000);
  }
}

function zuBlob(leinwand, guete) {
  return new Promise((fertig, schief) => {
    leinwand.toBlob(
      (b) => (b ? fertig(b) : schief(fehler('Das Bild konnte nicht gespeichert werden'))),
      'image/jpeg',
      guete
    );
  });
}

/**
 * Macht aus einer gewaehlten Datei ein kleines JPEG ohne Aufnahmeort.
 * Gibt { blob, adresse } zurueck. Die Adresse ist eine Vorschau und
 * muss mit vorschauWeg() wieder freigegeben werden.
 */
export async function bildAufbereiten(datei, { maxKante = MAX_KANTE } = {}) {
  if (!datei) throw fehler('Kein Bild gewaehlt');
  if (!ERLAUBT.includes(datei.type)) throw fehler('Nur JPG, PNG oder WebP');
  if (datei.size > MAX_DATEI) throw fehler('Die Datei ist zu gross');

  const bild = await laden(datei);
  const breite = bild.width || bild.naturalWidth;
  const hoehe = bild.height || bild.naturalHeight;
  if (!breite || !hoehe) throw fehler('Das Bild konnte nicht gelesen werden');

  const faktor = Math.min(1, maxKante / Math.max(breite, hoehe));
  const leinwand = document.createElement('canvas');
  leinwand.width = Math.max(1, Math.round(breite * faktor));
  leinwand.height = Math.max(1, Math.round(hoehe * faktor));
  const stift = leinwand.getContext('2d');
  if (!stift) throw fehler('Das Bild konnte nicht gelesen werden');
  stift.imageSmoothingQuality = 'high';
  stift.drawImage(bild, 0, 0, leinwand.width, leinwand.height);
  if (typeof bild.close === 'function') bild.close();

  // Solange verkleinern, bis das Bild unter der Grenze liegt.
  let blob = await zuBlob(leinwand, 0.82);
  for (const guete of [0.7, 0.6, 0.5]) {
    if (blob.size <= MAX_BYTES) break;
    blob = await zuBlob(leinwand, guete);
  }
  if (blob.size > MAX_BYTES) throw fehler('Das Bild ist auch verkleinert zu gross');

  return { blob, adresse: URL.createObjectURL(blob) };
}

export function vorschauWeg(adresse) {
  if (adresse && adresse.startsWith('blob:')) URL.revokeObjectURL(adresse);
}
