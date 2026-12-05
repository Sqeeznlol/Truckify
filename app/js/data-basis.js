// Gemeinsame Begriffe beider Umsetzungen der Datenschnittstelle.
//
// Jede Funktion gibt ein Versprechen. Preise, Total, Abholnummer und
// Statuswechsel rechnet und prueft immer die Datenschicht, nie der Aufrufer.
// Fehler kommen als Error mit .code: 'nicht-erlaubt', 'nicht-gefunden',
// 'grenze', 'besetzt', 'ungueltig'.


export const STATUS = ['neu', 'angenommen', 'bereit', 'abgeholt', 'abgelehnt', 'storniert'];
export const STATUS_TEXT = {
  neu: 'Neu', angenommen: 'Angenommen', bereit: 'Bereit', abgeholt: 'Abgeholt',
  abgelehnt: 'Abgelehnt', storniert: 'Storniert'
};
export const OFFENE_STATUS = ['neu', 'angenommen', 'bereit'];
export const MAX_OFFEN = 3;

export const SPOT_ARTEN = { baustelle: 'Baustelle', zwischennutzung: 'Zwischennutzung', event: 'Event', gewerbe: 'Gewerbegebiet' };

export function fehler(code, text) {
  const e = new Error(text);
  e.code = code;
  return e;
}
