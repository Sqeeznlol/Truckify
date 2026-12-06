// Zentrale Einstellungen der Veröffentlichung.
//
// Diese Datei liegt im Browser und ist für jeden lesbar. Nie Schlüssel
// hineinschreiben, die geheim bleiben müssen. Der Supabase-Schlüssel
// «service_role» gehört nie hierhin.

export const konfig = {
  /** Name und Adresse der App. */
  name: 'Truckify',
  domain: 'truckify.ch',

  /** Fassung, steht im Profil ganz unten. Bei jeder Runde hochzaehlen. */
  version: 'V24',

  /**
   * Beispiel-Trucks und Beispiel-Plätze beim ersten Öffnen anlegen.
   * Vor dem echten Start auf false setzen. In der Verwaltung lassen sie
   * sich auch nachträglich entfernen.
   */
  beispielDaten: true,

  /**
   * Angaben für das Impressum. Leere Felder zeigt die App als «fehlt noch».
   * Julian trägt sie vor dem Start ein und lässt sie rechtlich prüfen.
   */
  betreiber: {
    verantwortlich: '',
    adresse: '',
    email: '',
    telefon: '',
    handelsregister: ''
  },

  /**
   * Betreiber-Zugang. Ab Phase 2 entscheidet allein die Tabelle «admins»
   * in der Datenbank, wer Verwaltung sieht. Diese Liste gilt nur für die
   * Fassung ohne Datenbank.
   */
  adminEmails: [],

  /** Ab Phase 2. Nur die öffentliche Adresse und der anon-Schlüssel. */
  supabase: {
    url: 'https://udnhdfkppdoqipdiapui.supabase.co',
    anonKey: 'sb_publishable_-FfpEaORYBRY5QdvRQEH_A_L0kgTzse'
  },

  /**
   * Push-Meldungen. Nur der öffentliche VAPID-Schlüssel steht hier, der
   * geheime bleibt in der Edge-Funktion. Ist das Feld leer, bietet die
   * App keine Meldungen an. Schlüssel erzeugen: siehe supabase/LIESMICH.md.
   */
  push: {
    vapidOeffentlich: ''
  },

  /**
   * Cloudflare Turnstile gegen Missbrauch. Nur der öffentliche Schlüssel
   * (sitekey). Ist das Feld leer, läuft alles ohne Prüfung.
   */
  turnstile: {
    sitekey: ''
  }
};

/** Steht genug für ein gültiges Impressum bereit? */
export function impressumVollstaendig() {
  const b = konfig.betreiber;
  return Boolean(b.verantwortlich && b.adresse && b.email);
}
