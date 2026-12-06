// Supabase-Umsetzung der Datenschnittstelle.
//
// Dieselben Aufrufe wie in data-demo.js, nur holt und schreibt sie die
// Datenbank. Was geprueft oder gerechnet werden muss, macht die
// Datenbank in den Funktionen aus supabase/03_funktionen.sql. Diese
// Datei uebersetzt nur hin und zurueck.
//
// Namen: in der Datenbank mit Unterstrich (truck_id), im Code der App
// zusammengeschrieben (truckId). Die Umwandlung steht unten.

import { createClient } from '../lib/supabase.js';
import { erstelleBus, isoTag, schluessel, begrenzen } from './core.js';
import { konfig } from './konfig.js';
import { fehler } from './data-basis.js';

/* ---------- Fehler der Datenbank uebersetzen ---------- */

const KENNUNGEN = ['nicht-erlaubt', 'nicht-gefunden', 'grenze', 'besetzt', 'ungueltig'];

/**
 * Die Funktionen in der Datenbank melden "kennung: Text". Daraus wird
 * ein Error mit .code, wie ihn der Rest der App erwartet.
 */
function ausDb(e) {
  if (!e) return null;
  const roh = String(e.message || e.error_description || 'Unbekannter Fehler');

  // Netzfehler melden die Browser auf Englisch. Das sieht sonst der Gast.
  if (/failed to fetch|networkerror|load failed|fetch failed/i.test(roh)) {
    return fehler('ungueltig', 'Die Datenbank ist gerade nicht erreichbar.');
  }

  for (const k of KENNUNGEN) {
    if (roh.startsWith(`${k}:`)) return fehler(k, roh.slice(k.length + 1).trim());
  }
  // Regeln der Datenbank schlagen ohne Kennung zu, etwa wenn RLS eine
  // Zeile verweigert oder ein eindeutiger Index greift.
  if (e.code === '42501' || /row-level security/i.test(roh)) {
    return fehler('nicht-erlaubt', 'Dafür fehlen die Rechte');
  }
  if (e.code === '23505') return fehler('besetzt', 'Das ist schon vergeben');
  if (e.code === 'PGRST116') return fehler('nicht-gefunden', 'Nicht gefunden');
  return fehler('ungueltig', roh);
}

function pruefe({ data, error }) {
  if (error) throw ausDb(error);
  return data;
}

/* ---------- Zeilen in die Form der App bringen ---------- */

const ausTruck = (r) => r && ({
  id: r.id, inhaber: r.inhaber, name: r.name, kueche: r.kueche,
  beschreibung: r.beschreibung, telefon: r.telefon, foto: r.foto,
  zahlung: r.zahlung || [], vorbestellung: r.vorbestellung,
  geprueft: r.geprueft, ausgeblendet: r.ausgeblendet, beispiel: false
});

// Die Datenbank fuehrt Preise in Franken (numeric 7,2), die App rechnet
// ueberall in Rappen. Umgerechnet wird nur hier an der Grenze.
const inRappen = (franken) => Math.round(Number(franken) * 100);
const inFranken = (rappen) => Math.round(Number(rappen)) / 100;

const ausPosten = (r) => r && ({
  id: r.id, truckId: r.truck_id, name: r.name, beschreibung: r.beschreibung,
  preis: inRappen(r.preis), verfuegbar: r.verfuegbar, sortierung: r.sortierung,
  foto: r.foto || null
});

const ausSpot = (r) => r && ({
  id: r.id, adresse: r.adresse, art: r.art, personen: r.personen,
  strom: r.strom, lat: r.lat, lon: r.lon
});

// In der Datenbank steht die Zeit als time (08:00:00), die App will 08:00.
const kurzeZeit = (t) => String(t || '').slice(0, 5);

const ausPlan = (r) => r && ({
  id: r.id, truckId: r.truck_id, tag: r.tag, spotId: r.spot_id,
  adresse: r.adresse, lat: r.lat, lon: r.lon,
  von: kurzeZeit(r.von), bis: kurzeZeit(r.bis), ausverkauft: r.ausverkauft
});

const ausOrder = (r) => r && ({
  id: r.id, kundeId: r.kunde_id, truckId: r.truck_id, truckName: r.truck_name,
  tag: r.tag,
  posten: (r.posten || []).map((p) => ({
    menuPostenId: p.menu_item_id, name: p.name, menge: p.menge, preis: inRappen(p.preis)
  })),
  total: inRappen(r.total), abholzeit: r.abholzeit, vorname: r.vorname,
  anmerkung: r.anmerkung, nummer: r.nummer, status: r.status,
  verlauf: r.verlauf || [], erstellt: r.erstellt
});

const ausReview = (r) => r && ({
  id: r.id, truckId: r.truck_id, kundeId: r.kunde_id,
  sterne: r.sterne, text: r.text, zeit: r.zeit
});

const ausReport = (r) => r && ({
  id: r.id, truckId: r.truck_id, truckName: r.truck_name, kundeId: r.kunde_id,
  grund: r.grund, text: r.text, erledigt: r.erledigt, zeit: r.zeit
});

/* ---------- Die Umsetzung ---------- */

export class SupabaseDaten {
  constructor() {
    this.bus = erstelleBus();
    this.sb = createClient(konfig.supabase.url, konfig.supabase.anonKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
      realtime: { params: { eventsPerSecond: 4 } }
    });
    this.nutzer = null;
    this.meinTruck = null;
    this.admin = false;
    this._orte = null;
  }

  /* --- Start und Anmeldung --- */

  async start() {
    // Ansehen geht ohne Konto. Bestellen nicht: dafuer meldet man sich mit
    // seinem Google-Konto an. Ohne Sitzung bleibt der Nutzer leer.
    const { data: { session } } = await this.sb.auth.getSession();

    await this.#nutzerLesen(session);

    this.sb.auth.onAuthStateChange(async (ereignis, neu) => {
      if (['SIGNED_IN', 'SIGNED_OUT', 'USER_UPDATED'].includes(ereignis)) {
        await this.#nutzerLesen(neu);
        this.#melden('anmeldung', this.nutzer);
      }
    });

    this.#lauschen();
    return { nutzer: this.nutzer, beispielDaten: false };
  }

  async #nutzerLesen(session) {
    const u = session?.user || null;
    if (!u) { this.nutzer = null; this.meinTruck = null; this.admin = false; return; }

    // Ein Truck gehoert immer genau einem Zugang, siehe trucks_inhaber_idx.
    const { data: truck } = await this.sb
      .from('trucks').select('id').eq('inhaber', u.id).maybeSingle();
    this.meinTruck = truck?.id || null;

    // Betreiber ist, wer in admins steht. Die Regel laesst nur
    // Betreiber ihre eigene Zeile sehen, deshalb genuegt die Anzahl.
    const { count } = await this.sb
      .from('admins').select('email', { count: 'exact', head: true });
    this.admin = (count || 0) > 0;

    this.nutzer = {
      id: u.id,
      rolle: this.admin ? 'admin' : (this.meinTruck ? 'truck' : 'kunde'),
      truckId: this.meinTruck,
      email: u.email || null,
      name: u.user_metadata?.full_name || u.user_metadata?.name || null,
      anonym: !u.email
    };
  }

  /** Live-Updates. Welche Zeilen ankommen, entscheidet weiterhin RLS. */
  #lauschen() {
    this.sb.channel('truckify')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' },
        (n) => this.#melden('bestellungen', ausOrder(n.new || n.old)))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'plan' },
        (n) => this.#melden('plan', ausPlan(n.new || n.old)))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'trucks' },
        (n) => this.#melden('trucks', ausTruck(n.new || n.old)))
      .subscribe();
  }

  #melden(name, nutzlast) {
    this.bus.ruf(name, nutzlast);
    this.bus.ruf('alles', { name, daten: nutzlast });
  }

  anAenderung(name, f) { return this.bus.an(name, f); }

  nutzerId() { return this.nutzer?.id || null; }
  rolle() { return this.nutzer?.rolle || 'kunde'; }
  meinTruckId() { return this.meinTruck; }
  async istAdmin() { return this.admin; }

  /** Angemeldet heisst: ein echtes Konto, kein anonymer Zugang. */
  angemeldet() { return !!this.nutzer && !this.nutzer.anonym; }
  konto() {
    if (!this.angemeldet()) return null;
    return { email: this.nutzer.email, name: this.nutzer.name || null };
  }

  /**
   * Anmeldung mit dem Google-Konto. Der Browser verlaesst dabei die Seite
   * und kommt mit der fertigen Sitzung zurueck.
   */
  async anmeldenGoogle() {
    // Ist Google im Projekt noch nicht eingeschaltet, landet der Browser
    // sonst auf einer rohen Fehlerseite von Supabase. Darum vorher fragen.
    if (!(await this.#googleBereit())) {
      throw fehler('nicht-erlaubt', 'Die Anmeldung mit Google ist noch nicht eingerichtet. Bitte später nochmals versuchen.');
    }
    const { error } = await this.sb.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: location.origin + location.pathname + location.hash }
    });
    if (error) throw ausDb(error);
    return { weitergeleitet: true };
  }

  /**
   * Trucks und Betreiber melden sich mit einem Link per E-Mail an. Die
   * Demo-Anmeldung mit Rollenwahl gibt es hier nicht.
   */
  async anmelden(zielOderEmail) {
    const email = String(zielOderEmail || '').trim();
    if (!email.includes('@')) {
      throw fehler('ungueltig', 'E-Mail-Adresse fehlt');
    }
    const { error } = await this.sb.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: location.origin + location.pathname }
    });
    if (error) throw ausDb(error);
    return { gesendet: true, email };
  }

  /** Fragt Supabase, ob Google eingeschaltet ist. Ohne Antwort: ja. */
  async #googleBereit() {
    try {
      const r = await fetch(`${konfig.supabase.url}/auth/v1/settings`, {
        headers: { apikey: konfig.supabase.anonKey }
      });
      if (!r.ok) return true;
      const j = await r.json();
      return j?.external?.google !== false;
    } catch {
      return true;
    }
  }

  async abmelden() {
    const { error } = await this.sb.auth.signOut();
    if (error) throw ausDb(error);
    await this.#nutzerLesen(null);
    this.#melden('anmeldung', this.nutzer);
  }

  /* --- Lesen --- */

  async trucks({ alle = false } = {}) {
    // Die Regel trucks_lesen zeigt ohnehin nur, was sichtbar sein darf.
    let f = this.sb.from('trucks').select('*').order('name');
    if (!alle) f = f.eq('geprueft', true).eq('ausgeblendet', false);
    return pruefe(await f).map(ausTruck);
  }

  async truck(id) {
    const r = pruefe(await this.sb.from('trucks').select('*').eq('id', id).maybeSingle());
    if (!r) throw fehler('nicht-gefunden', 'Truck nicht gefunden');
    return ausTruck(r);
  }

  async spots() {
    return pruefe(await this.sb.from('spots').select('*').order('adresse')).map(ausSpot);
  }

  async plan(tag = isoTag()) {
    return pruefe(await this.sb.from('plan').select('*').eq('tag', tag)).map(ausPlan);
  }

  async planFuerTruck(truckId) {
    return pruefe(await this.sb.from('plan').select('*')
      .eq('truck_id', truckId).gte('tag', isoTag()).order('tag')).map(ausPlan);
  }

  async menu(truckId) {
    return pruefe(await this.sb.from('menu_items').select('*')
      .eq('truck_id', truckId).order('sortierung').order('name')).map(ausPosten);
  }

  async tagesmenuIds(truckId, tag = isoTag()) {
    const r = pruefe(await this.sb.from('daily_menu').select('menu_item_id')
      .eq('truck_id', truckId).eq('tag', tag));
    return r.map((x) => x.menu_item_id);
  }

  async tagesmenu(truckId, tag = isoTag()) {
    const [posten, ids] = await Promise.all([this.menu(truckId), this.tagesmenuIds(truckId, tag)]);
    const drin = new Set(ids);
    return posten.filter((p) => drin.has(p.id) && p.verfuegbar);
  }

  /** Alles, was die Startseite fuer einen Tag braucht, in einem Zug. */
  async entdecken(tag = isoTag()) {
    const [trucks, plaene] = await Promise.all([
      this.trucks(),
      this.plan(tag)
    ]);
    const nachTruck = new Map(plaene.map((p) => [p.truckId, p]));
    const mitPlan = trucks.filter((t) => nachTruck.has(t.id));
    if (!mitPlan.length) return [];

    const ids = mitPlan.map((t) => t.id);
    const [posten, tagesIds, reviews] = await Promise.all([
      pruefe(await this.sb.from('menu_items').select('*').in('truck_id', ids)),
      pruefe(await this.sb.from('daily_menu').select('truck_id, menu_item_id').in('truck_id', ids).eq('tag', tag)),
      pruefe(await this.sb.from('reviews').select('truck_id, sterne').in('truck_id', ids))
    ]);

    const heute = new Map();
    for (const z of tagesIds) {
      if (!heute.has(z.truck_id)) heute.set(z.truck_id, new Set());
      heute.get(z.truck_id).add(z.menu_item_id);
    }

    return mitPlan.map((truck) => {
      const drin = heute.get(truck.id) || new Set();
      const menu = posten
        .filter((p) => p.truck_id === truck.id && p.verfuegbar && drin.has(p.id))
        .map(ausPosten)
        .sort((a, b) => a.sortierung - b.sortierung || a.name.localeCompare(b.name, 'de-CH'));
      const eigene = reviews.filter((r) => r.truck_id === truck.id);
      return {
        truck,
        plan: nachTruck.get(truck.id),
        menu,
        abPreis: menu.length ? Math.min(...menu.map((m) => m.preis)) : null,
        bewertung: eigene.length
          ? { schnitt: eigene.reduce((s, r) => s + r.sterne, 0) / eigene.length, anzahl: eigene.length }
          : null
      };
    });
  }

  /* --- Bestellen --- */

  async bestellen(entwurf) {
    const posten = (entwurf?.posten || []).map((z) => ({
      menu_item_id: z.menuPostenId,
      menge: Math.floor(Number(z?.menge) || 0)
    }));
    const r = pruefe(await this.sb.rpc('bestellen', {
      p_truck_id: entwurf?.truckId,
      p_posten: posten,
      p_abholzeit: entwurf?.abholzeit,
      p_vorname: begrenzen(entwurf?.vorname, 40),
      p_anmerkung: begrenzen(entwurf?.anmerkung, 200)
    }));
    return ausOrder(r);
  }

  async meineBestellungen() {
    const id = this.nutzerId();
    if (!id) return [];
    return pruefe(await this.sb.from('orders').select('*')
      .eq('kunde_id', id).order('erstellt', { ascending: false })).map(ausOrder);
  }

  async bestellung(id) {
    const r = pruefe(await this.sb.from('orders').select('*').eq('id', id).maybeSingle());
    if (!r) throw fehler('nicht-gefunden', 'Bestellung nicht gefunden');
    return ausOrder(r);
  }

  async stornieren(id) {
    return ausOrder(pruefe(await this.sb.rpc('stornieren', { p_id: id })));
  }

  /* --- Truck-Portal --- */

  async truckBestellungen(truckId, { tag = null } = {}) {
    let f = this.sb.from('orders').select('*').eq('truck_id', truckId).order('abholzeit');
    if (tag) f = f.eq('tag', tag);
    return pruefe(await f).map(ausOrder);
  }

  async statusSetzen(id, neu) {
    return ausOrder(pruefe(await this.sb.rpc('status_setzen', { p_id: id, p_neu: neu })));
  }

  /**
   * Ein Truck traegt sich selbst ein, mit Kontakt und mindestens einem
   * Gericht. Alles in einem Aufruf, damit kein halber Eintrag entsteht.
   * Geprueft wird er spaeter vom Betreiber.
   */
  async truckAnlegen({ name, kueche = '', beschreibung = '', telefon = '', inhaberName = '', email = '', gerichte = [] }) {
    const r = pruefe(await this.sb.rpc('truck_anlegen', {
      p_name: begrenzen(name, 60),
      p_kueche: begrenzen(kueche, 40),
      p_beschreibung: begrenzen(beschreibung, 500),
      p_telefon: begrenzen(telefon, 30),
      p_inhaber_name: begrenzen(inhaberName, 80),
      p_email: begrenzen(email, 160),
      p_gerichte: (gerichte || []).slice(0, 40).map((g) => ({
        name: begrenzen(g.name, 80),
        beschreibung: begrenzen(g.beschreibung, 200),
        preis: inFranken(g.preis)
      }))
    }));
    this.meinTruck = r.id;
    if (this.nutzer) { this.nutzer.truckId = r.id; this.nutzer.rolle = this.admin ? 'admin' : 'truck'; }
    this.#melden('anmeldung', this.nutzer);
    return ausTruck(r);
  }

  /** Name und E-Mail des Inhabers. Lesen duerfen nur er selbst und der Betreiber. */
  async truckKontakt(truckId) {
    const r = pruefe(await this.sb.from('truck_kontakt').select('inhaber_name, email').eq('truck_id', truckId).maybeSingle());
    return r ? { inhaberName: r.inhaber_name, email: r.email } : null;
  }

  async truckSpeichern(truckId, teil) {
    const erlaubt = ['name', 'kueche', 'beschreibung', 'telefon', 'foto', 'zahlung', 'vorbestellung'];
    const feld = {};
    for (const [k, v] of Object.entries(teil || {})) {
      if (erlaubt.includes(k)) feld[k] = v;
      // geprueft und ausgeblendet laesst nur der Ausloeser in der
      // Datenbank durch, und nur fuer den Betreiber.
      else if (['geprueft', 'ausgeblendet'].includes(k)) feld[k] = v;
    }
    if (!Object.keys(feld).length) return this.truck(truckId);
    const r = pruefe(await this.sb.from('trucks').update(feld).eq('id', truckId).select().maybeSingle());
    if (!r) throw fehler('nicht-erlaubt', 'Fremde Trucks können nicht geändert werden');
    return ausTruck(r);
  }

  async menuPostenSpeichern(truckId, posten) {
    const feld = {
      truck_id: truckId,
      name: begrenzen(posten?.name, 80),
      beschreibung: begrenzen(posten?.beschreibung, 200),
      preis: inFranken(posten?.preis),
      verfuegbar: posten?.verfuegbar !== false,
      sortierung: Math.floor(Number(posten?.sortierung) || 0),
      foto: posten?.foto ? begrenzen(posten.foto, 400) : null
    };
    if (feld.name.length < 2) throw fehler('ungueltig', 'Name ist zu kurz');
    if (!(feld.preis >= 0.5 && feld.preis <= 200)) throw fehler('ungueltig', 'Preis liegt ausserhalb des Bereichs');

    const r = posten?.id
      ? pruefe(await this.sb.from('menu_items').update(feld).eq('id', posten.id).select().maybeSingle())
      : pruefe(await this.sb.from('menu_items').insert(feld).select().maybeSingle());
    if (!r) throw fehler('nicht-erlaubt', 'Fremde Gerichte können nicht geändert werden');
    this.#melden('menu', ausPosten(r));
    return ausPosten(r);
  }

  async menuPostenEntfernen(truckId, postenId) {
    pruefe(await this.sb.from('menu_items').delete().eq('id', postenId).eq('truck_id', truckId));
    this.#melden('menu', { entfernt: postenId });
  }

  async tagesmenuSetzen(truckId, tag, postenIds) {
    const ids = [...new Set(postenIds || [])];
    pruefe(await this.sb.from('daily_menu').delete().eq('truck_id', truckId).eq('tag', tag));
    if (ids.length) {
      pruefe(await this.sb.from('daily_menu').insert(
        ids.map((id) => ({ truck_id: truckId, tag, menu_item_id: id }))
      ));
    }
    const e = { id: `${truckId}-${tag}`, truckId, tag, postenIds: ids };
    this.#melden('menu', e);
    return e;
  }

  async planSpeichern(truckId, eintrag) {
    const r = pruefe(await this.sb.rpc('plan_speichern', {
      p_truck_id: truckId,
      p_tag: eintrag?.tag,
      p_von: eintrag?.von,
      p_bis: eintrag?.bis,
      p_spot_id: eintrag?.spotId || null,
      p_adresse: eintrag?.adresse || null,
      p_lat: eintrag?.spotId ? null : Number(eintrag?.lat),
      p_lon: eintrag?.spotId ? null : Number(eintrag?.lon),
      p_ausverkauft: !!eintrag?.ausverkauft
    }));
    return ausPlan(r);
  }

  async planEntfernen(truckId, tag) {
    const r = pruefe(await this.sb.from('plan').delete()
      .eq('truck_id', truckId).eq('tag', tag).select());
    if (!r.length) throw fehler('nicht-gefunden', 'Kein Standort an diesem Tag');
    this.#melden('plan', { entfernt: `${truckId}-${tag}` });
  }

  /* --- Bewertungen und Meldungen --- */

  async reviews(truckId) {
    return pruefe(await this.sb.from('reviews').select('*')
      .eq('truck_id', truckId).order('zeit', { ascending: false })).map(ausReview);
  }

  async bewerten(truckId, sterne, text = '') {
    const r = pruefe(await this.sb.rpc('bewerten', {
      p_truck_id: truckId,
      p_sterne: Math.round(Number(sterne)),
      p_text: begrenzen(text, 400)
    }));
    this.#melden('reviews', ausReview(r));
    return ausReview(r);
  }

  async melden(truckId, grund, text = '') {
    const r = pruefe(await this.sb.rpc('melden', {
      p_truck_id: truckId,
      p_grund: begrenzen(grund, 60),
      p_text: begrenzen(text, 400)
    }));
    this.#melden('reports', ausReport(r));
    return ausReport(r);
  }

  /* --- Verwaltung --- */

  #adminOderFehler() {
    if (!this.admin) throw fehler('nicht-erlaubt', 'Nur für den Betreiber');
  }

  async reports() {
    this.#adminOderFehler();
    return pruefe(await this.sb.from('reports').select('*')
      .order('erledigt').order('zeit', { ascending: false })).map(ausReport);
  }

  async reportErledigt(id) {
    this.#adminOderFehler();
    const r = pruefe(await this.sb.from('reports').update({ erledigt: true })
      .eq('id', id).select().maybeSingle());
    if (!r) throw fehler('nicht-gefunden', 'Meldung nicht gefunden');
    this.#melden('reports', ausReport(r));
    return ausReport(r);
  }

  async spotSpeichern(spot) {
    this.#adminOderFehler();
    const feld = {
      adresse: begrenzen(spot?.adresse, 160),
      art: spot?.art,
      personen: Math.floor(Number(spot?.personen) || 0),
      strom: !!spot?.strom,
      lat: Number(spot?.lat),
      lon: Number(spot?.lon)
    };
    if (feld.adresse.length < 4) throw fehler('ungueltig', 'Adresse fehlt');
    if (!(feld.lat >= 45.6 && feld.lat <= 47.9 && feld.lon >= 5.8 && feld.lon <= 10.6)) {
      throw fehler('ungueltig', 'Der Ort liegt nicht in der Schweiz');
    }
    const r = spot?.id
      ? pruefe(await this.sb.from('spots').update(feld).eq('id', spot.id).select().maybeSingle())
      : pruefe(await this.sb.from('spots').insert(feld).select().maybeSingle());
    this.#melden('spots', ausSpot(r));
    return ausSpot(r);
  }

  async spotEntfernen(id) {
    this.#adminOderFehler();
    pruefe(await this.sb.from('spots').delete().eq('id', id));
    this.#melden('spots', { entfernt: id });
  }

  async truckPruefung(truckId, { geprueft, ausgeblendet }) {
    this.#adminOderFehler();
    const feld = {};
    if (geprueft !== undefined) feld.geprueft = !!geprueft;
    if (ausgeblendet !== undefined) feld.ausgeblendet = !!ausgeblendet;
    const r = pruefe(await this.sb.from('trucks').update(feld).eq('id', truckId).select().maybeSingle());
    if (!r) throw fehler('nicht-gefunden', 'Truck nicht gefunden');
    return ausTruck(r);
  }

  /** Gibt es nur in der Demo. Mit Datenbank legt niemand Beispiele an. */
  async beispielDatenEntfernen() {
    this.#adminOderFehler();
  }

  async zuruecksetzen() {
    throw fehler('nicht-erlaubt', 'Mit Datenbank gibt es kein Zurücksetzen');
  }

  /* --- Fotos --- */

  /**
   * Legt ein Bild im Ordner des Trucks ab und gibt die Adresse zurueck.
   * Das Bild muss im Browser schon neu gerechnet sein, das entfernt den
   * Aufnahmeort und begrenzt die Groesse.
   */
  async fotoHochladen(truckId, blob, endung = 'jpg') {
    if (!blob) throw fehler('ungueltig', 'Kein Bild');
    if (blob.size > 2 * 1024 * 1024) throw fehler('grenze', 'Das Bild ist zu gross');
    const pfad = `${truckId}/${Date.now()}.${endung}`;
    const { error } = await this.sb.storage.from('truck-fotos')
      .upload(pfad, blob, { contentType: blob.type || 'image/jpeg', upsert: false });
    if (error) throw ausDb(error);
    const { data } = this.sb.storage.from('truck-fotos').getPublicUrl(pfad);
    return data.publicUrl;
  }

  /* --- Push-Meldungen --- */

  /**
   * Meldet dieses Geraet fuer Meldungen an. Die Adresse kommt vom
   * Push-Dienst des Browsers, nicht von uns.
   */
  async pushAnmelden({ endpunkt, p256dh, auth, geraet = '' }) {
    return pruefe(await this.sb.rpc('push_anmelden', {
      p_endpunkt: endpunkt, p_p256dh: p256dh, p_auth: auth, p_geraet: geraet
    }));
  }

  async pushAbmelden(endpunkt) {
    return pruefe(await this.sb.rpc('push_abmelden', { p_endpunkt: endpunkt }));
  }

  /* --- Schutz vor Missbrauch --- */

  /**
   * Schickt den Turnstile-Nachweis an die Edge-Funktion. Nur sie traegt
   * die Freigabe ein, der Browser kann das nicht.
   */
  async turnstilePruefen(token) {
    const { data, error } = await this.sb.functions.invoke('turnstile-pruefen', {
      body: { token }
    });
    if (error) throw fehler('ungueltig', 'Die Prüfung ist fehlgeschlagen.');
    return Boolean(data && data.frei);
  }

  /* --- Ortssuche --- */

  async orteSuchen(text, grenze = 8) {
    const s = schluessel(text);
    if (s.length < 2) return [];
    if (!this._orte) {
      const antwort = await fetch('data/orte.json');
      if (!antwort.ok) throw fehler('nicht-gefunden', 'Ortsliste fehlt');
      this._orte = (await antwort.json()).map(([name, kt, lat, lon, plz]) => ({
        name, kt, lat, lon, plz, s: schluessel(name)
      }));
    }
    const istPlz = /^\d{3,4}$/.test(s);
    const treffer = [];
    for (const o of this._orte) {
      let rang = -1;
      if (istPlz) { if (String(o.plz).startsWith(s)) rang = 0; }
      else if (o.s === s) rang = 0;
      else if (o.s.startsWith(s)) rang = 1;
      else if (o.s.includes(s)) rang = 2;
      if (rang >= 0) treffer.push({ ...o, rang });
      if (treffer.length > 400) break;
    }
    treffer.sort((a, b) => a.rang - b.rang || a.name.localeCompare(b.name, 'de-CH'));
    return treffer.slice(0, grenze).map(({ s: _, rang: __, ...rest }) => rest);
  }
}
