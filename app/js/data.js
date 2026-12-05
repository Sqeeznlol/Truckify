// Datenschnittstelle. Eine Fassade, zwei Umsetzungen.
//
// Steht in app/js/konfig.js eine Supabase-Adresse, laeuft die App gegen
// die Datenbank. Sonst gegen die Demo-Umsetzung im Browser. Alles
// uebrige im Code kennt nur `daten` und merkt den Unterschied nicht.
//
// Jede Funktion gibt ein Versprechen. Preise, Total, Abholnummer und
// Statuswechsel rechnet und prueft immer die Datenschicht, nie der
// Aufrufer. Fehler kommen als Error mit .code: 'nicht-erlaubt',
// 'nicht-gefunden', 'grenze', 'besetzt', 'ungueltig'.

import { konfig } from './konfig.js';

export { STATUS, STATUS_TEXT, OFFENE_STATUS, MAX_OFFEN, SPOT_ARTEN, fehler } from './data-basis.js';

/** Laeuft die App gegen die Datenbank? */
export const mitDatenbank = Boolean(konfig.supabase.url && konfig.supabase.anonKey);

const modul = mitDatenbank
  ? await import('./data-supabase.js')
  : await import('./data-demo.js');

export const daten = mitDatenbank ? new modul.SupabaseDaten() : new modul.DemoDaten();
