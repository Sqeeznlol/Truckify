// Demo-Umsetzung der Datenschnittstelle: alles im Browser.
//
// Diese Datei wird geladen, solange in app/js/konfig.js keine
// Supabase-Adresse steht. Sie ist die Vorlage dafuer, was
// data-supabase.js koennen muss.

import { ablage, erstelleBus, isoTag, istOffen, zeitAmTag, zufallId, begrenzen, schluessel } from './core.js';
import { konfig } from './konfig.js';
import { fehler, OFFENE_STATUS, MAX_OFFEN, SPOT_ARTEN } from './data-basis.js';

/* ---------- Beispiel-Daten ---------- */

// Abstrakte Platzhalter-Flaeche, damit Marker unterscheidbar sind.
// Echte Fotos kommen in Phase 2 aus dem Speicher. Keine Buchstaben, kein Zeichen.
const BEISPIEL_TRUCKS = [
  {
    name: 'Alpenburger', kueche: 'Burger',
    beschreibung: 'Rindfleisch aus der Zentralschweiz, Brot vom Beck im Dorf. Pommes frisch geschnitten.',
    telefon: '+41 41 700 11 22', zahlung: ['bar', 'twint'], vorbestellung: true,
    menu: [
      ['Alpenburger', 'Rind, Bergkäse, Zwiebelkonfit', 1650],
      ['Cheeseburger', 'Rind, Cheddar, Essiggurke', 1450],
      ['Gemüseburger', 'Linsen-Randen-Tätschli, Kräuterquark', 1450],
      ['Pommes', 'frisch geschnitten, mit Meersalz', 650],
      ['Suessmost', '3 dl, aus Baar', 400]
    ]
  },
  {
    name: 'Rollende Pizzeria', kueche: 'Pizza',
    beschreibung: 'Holzofen auf dem Anhänger. Teig 48 Stunden geruht.',
    telefon: '+41 41 700 22 33', zahlung: ['bar', 'twint', 'karte'], vorbestellung: true,
    menu: [
      ['Margherita', 'Tomate, Mozzarella, Basilikum', 1400],
      ['Salami piccante', 'Tomate, Mozzarella, scharfe Salami', 1700],
      ['Quattro formaggi', 'Vier Käse, ohne Tomate', 1800],
      ['Focaccia', 'Rosmarin, Olivenoel', 600]
    ]
  },
  {
    name: 'Chäsgrotte', kueche: 'Schweizer Küche',
    beschreibung: 'Raclette im Brot und Chässchnitte. Käse von der Alp Rigi.',
    telefon: '+41 41 700 33 44', zahlung: ['bar', 'twint'], vorbestellung: true,
    menu: [
      ['Raclette im Brot', 'mit Essiggurken und Silberzwiebeln', 1200],
      ['Chässchnitte', 'Bauernbrot, Weisswein, Bergkäse', 1500],
      ['Rösti mit Spiegelei', 'Butter-Rösti vom Blech', 1400],
      ['Rivella', '5 dl', 400]
    ]
  },
  {
    name: 'Banh Mi Bros', kueche: 'Vietnamesisch',
    beschreibung: 'Baguette, eingelegtes Gemüse, frische Kräuter. Auch vegan.',
    telefon: '+41 41 700 44 55', zahlung: ['twint', 'karte'], vorbestellung: true,
    menu: [
      ['Banh Mi Schwein', 'Zitronengras-Schwein, Koriander', 1350],
      ['Banh Mi Tofu', 'gebratener Tofu, vegan', 1250],
      ['Sommerrollen', 'zwei Stück, Erdnusssauce', 900],
      ['Eiskaffee', 'vietnamesisch, gesuesst', 550]
    ]
  },
  {
    name: 'Döner Express', kueche: 'Döner',
    beschreibung: 'Kalbsspiess, Brot aus eigenem Ofen, Sauce nach Wahl.',
    telefon: '+41 41 700 55 66', zahlung: ['bar', 'twint'], vorbestellung: false,
    menu: [
      ['Döner im Brot', 'Kalb, Salat, Sauce nach Wahl', 1200],
      ['Döner Teller', 'mit Reis und Salat', 1800],
      ['Falafel im Brot', 'vegan', 1100],
      ['Ayran', '2.5 dl', 350]
    ]
  },
  {
    name: 'Curry Caravan', kueche: 'Indisch',
    beschreibung: 'Zwei Curries am Tag, Reis und Naan. Immer eines vegan.',
    telefon: '+41 41 700 66 77', zahlung: ['bar', 'twint', 'karte'], vorbestellung: true,
    menu: [
      ['Butter Chicken', 'mit Basmati', 1700],
      ['Dal Tadka', 'gelbe Linsen, vegan', 1400],
      ['Naan', 'aus dem Ofen', 400],
      ['Mango Lassi', '3 dl', 550]
    ]
  },
  {
    name: 'Kaffeewagen Zug', kueche: 'Kaffee und Gebäck',
    beschreibung: 'Rösterei aus Luzern, Gipfeli vom Beck. Morgens an der Baustelle.',
    telefon: '+41 41 700 77 88', zahlung: ['bar', 'twint'], vorbestellung: true,
    menu: [
      ['Kaffee Crema', '2 dl', 420],
      ['Cappuccino', 'mit Hafermilch möglich', 480],
      ['Gipfeli', 'Butter', 280],
      ['Nussgipfel', 'frisch vom Beck', 380]
    ]
  },
  {
    name: 'Poke Point', kueche: 'Poke Bowl',
    beschreibung: 'Bowls mit Lachs, Thon oder Tofu. Reis oder Salat als Basis.',
    telefon: '+41 41 700 88 99', zahlung: ['twint', 'karte'], vorbestellung: true,
    menu: [
      ['Lachs Bowl', 'Avocado, Edamame, Sesam', 1900],
      ['Tofu Bowl', 'vegan, Mango und Gurke', 1650],
      ['Miso-Suppe', '2 dl', 500]
    ]
  }
];

const BEISPIEL_SPOTS = [
  ['Baustelle Zug Nord, Industriestrasse 14, 6300 Zug', 'baustelle', 120, true, 47.1795, 8.5125],
  ['Baustelle Suurstoffi, Suurstoffistrasse 2, 6343 Rotkreuz', 'baustelle', 220, true, 47.1420, 8.4318],
  ['Zwischennutzung Lorzenpark, Dorfstrasse 40, 6330 Cham', 'zwischennutzung', 60, false, 47.1823, 8.4620],
  ['Baustelle Bahnhof Baar, Bahnhofstrasse 5, 6340 Baar', 'baustelle', 90, true, 47.1960, 8.5290],
  ['Gewerbegebiet Steinhausen, Bahnhofstrasse 3, 6312 Steinhausen', 'gewerbe', 310, true, 47.1965, 8.4860],
  ['Baustelle Hochschule Luzern, Werftestrasse 4, 6005 Luzern', 'baustelle', 180, true, 47.0455, 8.3115],
  ['Event Seepromenade, Seestrasse 1, 6300 Zug', 'event', 400, false, 47.1690, 8.5155],
  ['Baustelle Sihlcity Areal, Kalanderplatz 1, 8045 Zürich', 'baustelle', 260, true, 47.3575, 8.5240],
  ['Baustelle Europaallee, Lagerstrasse 20, 8004 Zürich', 'baustelle', 340, true, 47.3775, 8.5325],
  ['Zwischennutzung Westhive, Hardturmstrasse 161, 8005 Zürich', 'zwischennutzung', 150, true, 47.3925, 8.5110],
  ['Baustelle Bahnhof Zug, Alpenstrasse 15, 6300 Zug', 'baustelle', 140, true, 47.1735, 8.5155],
  ['Baustelle Rontal, Rontalstrasse 8, 6032 Emmen', 'baustelle', 110, true, 47.0795, 8.3005]
];

/**
 * Standzeiten der Beispiel-Trucks. Richtet sich nach der Uhrzeit beim Oeffnen,
 * damit zu jeder Tageszeit ein Teil offen und ein Teil geschlossen ist.
 * Laenge 3 bis 5 Stunden, Beginn zur vollen oder halben Stunde.
 */
function standzeit(i, stunde) {
  const PAD = (n) => String(n).padStart(2, '0');
  // Jeder zweite Truck ist jetzt offen, die uebrigen frueher oder spaeter.
  const muster = [
    { versatz: -1, dauer: 4, halb: false },   // laeuft, schliesst bald
    { versatz: 2, dauer: 3, halb: true },     // kommt spaeter
    { versatz: -2, dauer: 5, halb: true },    // laeuft seit laengerem
    { versatz: -6, dauer: 4, halb: false },   // heute schon vorbei
    { versatz: 0, dauer: 4, halb: false },    // faengt gerade an
    { versatz: 3, dauer: 3, halb: false },    // kommt spaeter
    { versatz: -3, dauer: 5, halb: true },    // laeuft
    { versatz: -8, dauer: 3, halb: false }    // vorbei
  ][i % 8];
  const start = Math.max(5, Math.min(20, stunde + muster.versatz));
  const ende = Math.min(23, start + muster.dauer);
  return {
    von: `${PAD(start)}:${muster.halb ? '30' : '00'}`,
    bis: `${PAD(ende)}:${muster.halb ? '00' : '30'}`
  };
}

// Standzeiten fuer morgen. Nur Beispiel-Daten.
const MORGEN_ZEITEN = [
  ['06:30', '10:00'], ['11:00', '14:00'], ['11:30', '14:30'],
  ['10:00', '13:30'], ['16:00', '20:00'], ['11:00', '15:00']
];

function beispielAufbauen() {
  const heute = isoTag();
  const morgen = isoTag(new Date(Date.now() + 86400000));
  const jetzt = new Date();
  const h = jetzt.getHours();

  const spots = BEISPIEL_SPOTS.map((s, i) => ({
    id: `spot-${i + 1}`, adresse: s[0], art: s[1], personen: s[2], strom: s[3], lat: s[4], lon: s[5]
  }));

  const trucks = [];
  const menuPosten = [];
  const plan = [];
  const tagesmenu = [];

  BEISPIEL_TRUCKS.forEach((t, i) => {
    const id = `truck-${i + 1}`;
    trucks.push({
      id, inhaber: `demo-inhaber-${i + 1}`, name: t.name, kueche: t.kueche,
      // Kein erfundenes Foto: ein echter Truck laedt seines im Portal hoch.
      beschreibung: t.beschreibung, telefon: t.telefon, foto: null,
      zahlung: t.zahlung, vorbestellung: t.vorbestellung,
      geprueft: true, ausgeblendet: false, beispiel: true
    });
    t.menu.forEach(([name, text, preis], k) => {
      menuPosten.push({
        id: `${id}-m${k + 1}`, truckId: id, name, beschreibung: text,
        preis, verfuegbar: true, foto: null
      });
    });

    const { von, bis } = standzeit(i, h);
    const spot = spots[i % spots.length];

    plan.push({
      id: `plan-${id}-${heute}`, truckId: id, tag: heute, spotId: spot.id,
      adresse: spot.adresse, lat: spot.lat, lon: spot.lon, von, bis, ausverkauft: false
    });
    // Nicht jeder Truck faehrt jeden Tag, und nicht alle zur gleichen Zeit.
    // Acht gleiche Zeiten von 11:00 bis 14:00 sehen nach Attrappe aus.
    if (i % 4 !== 3) {
      const spotM = spots[(i + 4) % spots.length];
      const zeitM = MORGEN_ZEITEN[i % MORGEN_ZEITEN.length];
      plan.push({
        id: `plan-${id}-${morgen}`, truckId: id, tag: morgen, spotId: spotM.id,
        adresse: spotM.adresse, lat: spotM.lat, lon: spotM.lon,
        von: zeitM[0], bis: zeitM[1], ausverkauft: false
      });
    }

    const eigene = menuPosten.filter((m) => m.truckId === id);
    for (const tag of [heute, morgen]) {
      tagesmenu.push({
        id: `tm-${id}-${tag}`, truckId: id, tag,
        postenIds: eigene.slice(0, Math.max(2, eigene.length - 1)).map((m) => m.id)
      });
    }
  });

  return { trucks, menuPosten, plan, tagesmenu, spots, bestellungen: [], reviews: [], reports: [] };
}

/** Ohne Beispiel-Daten: alles leer. Trucks und Plaetze entstehen im Betrieb. */
function leereDb() {
  return {
    trucks: [], menuPosten: [], plan: [], tagesmenu: [], spots: [],
    bestellungen: [], reviews: [], reports: []
  };
}

/* ---------- Demo-Umsetzung im Browser ---------- */

const ABLAGE_SCHLUESSEL = 'demo-daten-v1';

class DemoDaten {
  constructor() {
    this.bus = erstelleBus();
    this.db = null;
    this.nutzer = null;
  }

  /* --- Start und Anmeldung --- */

  async start() {
    let nutzer = ablage.lies('nutzer');
    if (!nutzer || !nutzer.id) {
      // Die Kennung gibt es von Anfang an, das Konto erst nach der
      // Anmeldung. Ohne email ist niemand angemeldet und kann bestellen.
      nutzer = { id: `gast-${zufallId(12)}`, rolle: 'kunde', truckId: null, email: null, name: null };
      ablage.schreib('nutzer', nutzer);
    }
    this.nutzer = nutzer;

    const gespeichert = ablage.lies(ABLAGE_SCHLUESSEL);
    const heute = isoTag();
    if (gespeichert && gespeichert.tag === heute) {
      this.db = gespeichert.db;
      // Zeiten eines frueheren Besuchs am selben Tag auffrischen
      this.#zeitenAuffrischen();
    } else {
      this.db = konfig.beispielDaten ? beispielAufbauen() : leereDb();
      // Bestellungen eines frueheren Tages behalten
      if (gespeichert && gespeichert.db && Array.isArray(gespeichert.db.bestellungen)) {
        this.db.bestellungen = gespeichert.db.bestellungen;
        this.db.reviews = gespeichert.db.reviews || [];
        this.db.reports = gespeichert.db.reports || [];
      }
      this.#sichern();
    }
    return { nutzer: this.nutzer, beispielDaten: konfig.beispielDaten };
  }

  #zeitenAuffrischen() {
    const heute = isoTag();
    const h = new Date().getHours();
    this.db.plan.filter((p) => p.tag === heute).forEach((p, i) => {
      const z = standzeit(i, h);
      p.von = z.von;
      p.bis = z.bis;
    });
    this.#sichern();
  }

  #sichern() {
    ablage.schreib(ABLAGE_SCHLUESSEL, { tag: isoTag(), db: this.db });
  }

  #melden(name, daten) {
    this.#sichern();
    this.bus.ruf(name, daten);
    this.bus.ruf('alles', { name, daten });
  }

  /** Live-Updates. Namen: 'trucks', 'plan', 'menu', 'bestellungen', 'spots', 'alles' */
  anAenderung(name, f) { return this.bus.an(name, f); }

  nutzerId() { return this.nutzer?.id || null; }
  rolle() { return this.nutzer?.rolle || 'kunde'; }
  meinTruckId() { return this.nutzer?.truckId || null; }
  async istAdmin() { return this.nutzer?.rolle === 'admin'; }

  angemeldet() { return !!this.nutzer?.email; }
  konto() {
    if (!this.angemeldet()) return null;
    return { email: this.nutzer.email, name: this.nutzer.name || null };
  }

  /**
   * Ohne Datenbank gibt es kein echtes Google. Die Anmeldung wird hier
   * nachgestellt, damit der Ablauf derselbe ist.
   */
  async anmeldenGoogle() {
    this.nutzer = {
      ...this.nutzer,
      email: this.nutzer?.email || 'gast@beispiel.ch',
      name: this.nutzer?.name || 'Gast'
    };
    ablage.schreib('nutzer', this.nutzer);
    this.#melden('anmeldung', this.nutzer);
    return { weitergeleitet: false };
  }

  /** Demo-Anmeldung. In Phase 2: E-Mail-Link über Supabase. */
  async anmelden(rolle, truckId = null) {
    if (!['kunde', 'truck', 'admin'].includes(rolle)) throw fehler('ungueltig', 'Rolle unbekannt');
    if (rolle === 'truck' && !this.db.trucks.some((t) => t.id === truckId)) {
      throw fehler('nicht-gefunden', 'Truck nicht gefunden');
    }
    // Auch die Rollenwahl gilt als angemeldet, sonst koennte ein Truck in
    // der Demo nichts bestellen und saehe seine eigenen Ansichten nicht.
    const post = { kunde: 'gast', truck: 'truck', admin: 'betreiber' }[rolle];
    this.nutzer = {
      ...this.nutzer,
      rolle,
      truckId: rolle === 'truck' ? truckId : null,
      email: `${post}@beispiel.ch`,
      name: { kunde: 'Gast', truck: 'Truck', admin: 'Betreiber' }[rolle]
    };
    ablage.schreib('nutzer', this.nutzer);
    this.#melden('anmeldung', this.nutzer);
    return this.nutzer;
  }

  async abmelden() {
    this.nutzer = { ...this.nutzer, rolle: 'kunde', truckId: null, email: null, name: null };
    ablage.schreib('nutzer', this.nutzer);
    this.#melden('anmeldung', this.nutzer);
    return this.nutzer;
  }

  /* --- Lesen --- */

  async trucks({ alle = false } = {}) {
    return this.db.trucks
      .filter((t) => alle || (t.geprueft && !t.ausgeblendet))
      .map((t) => ({ ...t }));
  }

  async truck(id) {
    const t = this.db.trucks.find((x) => x.id === id);
    if (!t) throw fehler('nicht-gefunden', 'Truck nicht gefunden');
    return { ...t };
  }

  async spots() { return this.db.spots.map((s) => ({ ...s })); }

  async plan(tag = isoTag()) {
    return this.db.plan.filter((p) => p.tag === tag).map((p) => ({ ...p }));
  }

  async planFuerTruck(truckId) {
    return this.db.plan.filter((p) => p.truckId === truckId).map((p) => ({ ...p }));
  }

  async menu(truckId) {
    return this.db.menuPosten.filter((m) => m.truckId === truckId).map((m) => ({ ...m }));
  }

  /** Tagesmenu als Posten-Liste, bereits mit Preis und Verfügbarkeit. */
  async tagesmenu(truckId, tag = isoTag()) {
    const eintrag = this.db.tagesmenu.find((t) => t.truckId === truckId && t.tag === tag);
    if (!eintrag) return [];
    return eintrag.postenIds
      .map((id) => this.db.menuPosten.find((m) => m.id === id))
      .filter(Boolean)
      .map((m) => ({ ...m }));
  }

  async tagesmenuIds(truckId, tag = isoTag()) {
    const e = this.db.tagesmenu.find((t) => t.truckId === truckId && t.tag === tag);
    return e ? [...e.postenIds] : [];
  }

  /** Alles, was die Startseite braucht: Trucks mit Plan und Tagesmenu-Vorschau. */
  async entdecken(tag = isoTag()) {
    const trucks = await this.trucks();
    const plan = await this.plan(tag);
    return trucks.map((t) => {
      const p = plan.find((x) => x.truckId === t.id) || null;
      const menu = p ? this.db.tagesmenu.find((x) => x.truckId === t.id && x.tag === tag) : null;
      const posten = (menu?.postenIds || [])
        .map((id) => this.db.menuPosten.find((m) => m.id === id))
        .filter((m) => m && m.verfuegbar);
      return {
        truck: t,
        plan: p,
        offen: istOffen(p),
        menuVorschau: posten.slice(0, 3).map((m) => ({ ...m })),
        abPreis: posten.length ? Math.min(...posten.map((m) => m.preis)) : null
      };
    });
  }

  /* --- Bestellen --- */

  /**
   * Bestellt. Preise, Total und Abholnummer rechnet diese Schicht.
   * entwurf: { truckId, posten: [{ menuPostenId, menge }], abholzeit, vorname, anmerkung }
   */
  async bestellen(entwurf) {
    const nutzerId = this.nutzerId();
    // Bestellen geht nur mit Konto, genau wie public.hat_konto() in der
    // Datenbank es verlangt.
    if (!nutzerId || !this.angemeldet()) throw fehler('nicht-erlaubt', 'Nicht angemeldet');

    const truck = this.db.trucks.find((t) => t.id === entwurf?.truckId);
    if (!truck || truck.ausgeblendet || !truck.geprueft) throw fehler('nicht-gefunden', 'Truck nicht gefunden');
    if (!truck.vorbestellung) throw fehler('nicht-erlaubt', 'Dieser Truck nimmt keine Vorbestellungen');

    const offene = this.db.bestellungen.filter(
      (b) => b.kundeId === nutzerId && OFFENE_STATUS.includes(b.status)
    );
    if (offene.length >= MAX_OFFEN) {
      throw fehler('grenze', `Mehr als ${MAX_OFFEN} offene Bestellungen sind nicht möglich`);
    }

    const tag = isoTag();
    const heutigesMenu = await this.tagesmenuIds(entwurf.truckId, tag);
    const zeilen = [];
    for (const z of entwurf?.posten || []) {
      const menge = Math.floor(Number(z?.menge) || 0);
      if (menge < 1 || menge > 20) throw fehler('ungueltig', 'Menge muss zwischen 1 und 20 liegen');
      const posten = this.db.menuPosten.find((m) => m.id === z.menuPostenId && m.truckId === truck.id);
      if (!posten) throw fehler('nicht-gefunden', 'Gericht nicht gefunden');
      if (!posten.verfuegbar || !heutigesMenu.includes(posten.id)) {
        throw fehler('ungueltig', `${posten.name} ist heute nicht im Angebot`);
      }
      // Preis kommt aus der Datenschicht, nie aus dem Entwurf.
      zeilen.push({ menuPostenId: posten.id, name: posten.name, menge, preis: posten.preis });
    }
    if (!zeilen.length) throw fehler('ungueltig', 'Die Bestellung ist leer');
    if (zeilen.reduce((s, z) => s + z.menge, 0) > 40) throw fehler('grenze', 'Zu viele Positionen');

    const plan = this.db.plan.find((p) => p.truckId === truck.id && p.tag === tag);
    if (!plan) throw fehler('ungueltig', 'Der Truck steht heute nirgends');
    if (plan.ausverkauft) throw fehler('ungueltig', 'Der Truck ist für heute ausverkauft');

    const zeit = new Date(entwurf?.abholzeit);
    if (Number.isNaN(zeit.getTime())) throw fehler('ungueltig', 'Abholzeit fehlt');
    const von = zeitAmTag(tag, plan.von);
    const bis = zeitAmTag(tag, plan.bis);
    if (zeit < von || zeit > bis) throw fehler('ungueltig', 'Abholzeit liegt ausserhalb der Standzeit');
    if (zeit.getTime() < Date.now() - 60000) throw fehler('ungueltig', 'Abholzeit liegt in der Vergangenheit');

    const vorname = begrenzen(entwurf?.vorname, 40);
    if (vorname.length < 2) throw fehler('ungueltig', 'Vorname fehlt');

    const total = zeilen.reduce((s, z) => s + z.preis * z.menge, 0);
    const heuteBeiTruck = this.db.bestellungen.filter((b) => b.truckId === truck.id && b.tag === tag);
    const nummer = 100 + heuteBeiTruck.length + 1;

    const bestellung = {
      id: `best-${zufallId(12)}`,
      kundeId: nutzerId,
      truckId: truck.id,
      truckName: truck.name,
      tag,
      posten: zeilen,
      total,
      abholzeit: zeit.toISOString(),
      vorname,
      anmerkung: begrenzen(entwurf?.anmerkung, 200),
      nummer,
      status: 'neu',
      verlauf: [{ status: 'neu', zeit: new Date().toISOString() }],
      erstellt: new Date().toISOString()
    };
    this.db.bestellungen.push(bestellung);
    this.#melden('bestellungen', bestellung);
    return { ...bestellung };
  }

  async meineBestellungen() {
    const id = this.nutzerId();
    return this.db.bestellungen
      .filter((b) => b.kundeId === id)
      .sort((a, b) => b.erstellt.localeCompare(a.erstellt))
      .map((b) => ({ ...b }));
  }

  async bestellung(id) {
    const b = this.db.bestellungen.find((x) => x.id === id);
    if (!b) throw fehler('nicht-gefunden', 'Bestellung nicht gefunden');
    const meine = b.kundeId === this.nutzerId();
    const meinTruck = this.rolle() === 'truck' && b.truckId === this.meinTruckId();
    if (!meine && !meinTruck && this.rolle() !== 'admin') {
      throw fehler('nicht-erlaubt', 'Keine Berechtigung für diese Bestellung');
    }
    return { ...b };
  }

  async stornieren(id) {
    const b = this.db.bestellungen.find((x) => x.id === id);
    if (!b) throw fehler('nicht-gefunden', 'Bestellung nicht gefunden');
    if (b.kundeId !== this.nutzerId()) throw fehler('nicht-erlaubt', 'Nur eigene Bestellungen');
    if (!['neu', 'angenommen'].includes(b.status)) {
      throw fehler('ungueltig', 'Diese Bestellung kann nicht mehr storniert werden');
    }
    b.status = 'storniert';
    b.verlauf.push({ status: 'storniert', zeit: new Date().toISOString() });
    this.#melden('bestellungen', b);
    return { ...b };
  }

  /* --- Truck-Portal --- */

  async truckBestellungen(truckId, { tag = null } = {}) {
    if (this.rolle() !== 'admin' && this.meinTruckId() !== truckId) {
      throw fehler('nicht-erlaubt', 'Nur eigene Bestellungen');
    }
    return this.db.bestellungen
      .filter((b) => b.truckId === truckId && (!tag || b.tag === tag))
      .sort((a, b) => a.abholzeit.localeCompare(b.abholzeit))
      .map((b) => ({ ...b }));
  }

  static ERLAUBT = {
    neu: ['angenommen', 'abgelehnt'],
    angenommen: ['bereit', 'abgelehnt'],
    bereit: ['abgeholt'],
    abgeholt: [], abgelehnt: [], storniert: []
  };

  async statusSetzen(id, neu) {
    const b = this.db.bestellungen.find((x) => x.id === id);
    if (!b) throw fehler('nicht-gefunden', 'Bestellung nicht gefunden');
    if (this.rolle() !== 'admin' && this.meinTruckId() !== b.truckId) {
      throw fehler('nicht-erlaubt', 'Nur Bestellungen am eigenen Truck');
    }
    if (!(DemoDaten.ERLAUBT[b.status] || []).includes(neu)) {
      throw fehler('ungueltig', `Wechsel von ${b.status} zu ${neu} ist nicht erlaubt`);
    }
    b.status = neu;
    b.verlauf.push({ status: neu, zeit: new Date().toISOString() });
    this.#melden('bestellungen', b);
    return { ...b };
  }

  #meinTruckOderFehler(truckId) {
    if (this.rolle() === 'admin') return;
    if (this.rolle() !== 'truck' || this.meinTruckId() !== truckId) {
      throw fehler('nicht-erlaubt', 'Fremde Trucks können nicht geändert werden');
    }
  }

  /** Ein Truck traegt sich selbst ein. Geprueft wird er spaeter. */
  async truckAnlegen({ name, kueche = '', beschreibung = '', telefon = '', inhaberName = '', email = '', gerichte = [] }) {
    const nutzerId = this.nutzerId();
    if (!nutzerId || !this.angemeldet()) throw fehler('nicht-erlaubt', 'Nicht angemeldet');
    if (this.db.trucks.some((t) => t.inhaber === nutzerId)) {
      throw fehler('grenze', 'Es gibt schon einen Truck zu diesem Zugang');
    }
    const n = begrenzen(name, 60);
    if (n.length < 2) throw fehler('ungueltig', 'Name des Wägeli fehlt');
    // Dieselben Pflichtfelder wie public.truck_anlegen in der Datenbank.
    if (begrenzen(inhaberName, 80).length < 2) throw fehler('ungueltig', 'Dein Name fehlt');
    if (String(telefon).replace(/\D/g, '').length < 9) throw fehler('ungueltig', 'Telefonnummer fehlt oder ist zu kurz');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(email).trim())) throw fehler('ungueltig', 'E-Mail-Adresse stimmt nicht');
    const liste = (gerichte || []).slice(0, 40);
    if (!liste.length) throw fehler('ungueltig', 'Mindestens ein Gericht mit Preis eintragen');
    for (const g of liste) {
      if (begrenzen(g.name, 80).length < 2) throw fehler('ungueltig', 'Ein Gericht hat keinen Namen');
      if (!(g.preis >= 50 && g.preis <= 20000)) throw fehler('ungueltig', `Preis bei «${g.name}» muss zwischen CHF 0.50 und CHF 200.00 liegen`);
    }

    const truck = {
      id: `truck-${zufallId(8)}`, inhaber: nutzerId, name: n,
      kueche: begrenzen(kueche, 40), beschreibung: begrenzen(beschreibung, 500),
      telefon: begrenzen(telefon, 30), foto: null, zahlung: ['bar'],
      // Ohne Datenbank gibt es keinen Betreiber, der pruefen koennte. Der
      // Truck ist darum sofort sichtbar, sonst fuehrt die Demo ins Leere.
      // Mit Datenbank steht hier false und der Betreiber gibt ihn frei.
      vorbestellung: true, geprueft: true, ausgeblendet: false, beispiel: false
    };
    this.db.trucks.push(truck);
    this.db.kontakte = this.db.kontakte || {};
    this.db.kontakte[truck.id] = { inhaberName: begrenzen(inhaberName, 80), email: String(email).trim().toLowerCase() };
    liste.forEach((g) => this.db.menuPosten.push({
      id: `${truck.id}-m${zufallId(6)}`, truckId: truck.id, name: begrenzen(g.name, 80),
      beschreibung: begrenzen(g.beschreibung, 200), preis: Math.round(g.preis),
      verfuegbar: true, foto: null
    }));
    // Wie im Portal: neue Gerichte sind gleich im Angebot von heute.
    this.db.tagesmenu.push({
      id: `tm-${truck.id}-${isoTag()}`, truckId: truck.id, tag: isoTag(),
      postenIds: this.db.menuPosten.filter((m) => m.truckId === truck.id).map((m) => m.id)
    });
    this.nutzer.rolle = this.nutzer.rolle === 'admin' ? 'admin' : 'truck';
    this.nutzer.truckId = truck.id;
    ablage.schreib('nutzer', this.nutzer);
    this.#sichern();
    this.#melden('trucks', truck);
    this.#melden('anmeldung', this.nutzer);
    return { ...truck };
  }

  async truckKontakt(truckId) {
    const eigen = this.nutzer?.truckId === truckId;
    if (!eigen && this.rolle() !== 'admin') throw fehler('nicht-erlaubt', 'Dafür fehlen die Rechte');
    return this.db.kontakte?.[truckId] || null;
  }

  /**
   * Ohne Datenbank bleibt das Bild im Browser. Die Adresse ist eine
   * data-Adresse, keine Datei im Speicher.
   */
  async fotoHochladen(truckId, blob) {
    this.#meinTruckOderFehler(truckId);
    if (!blob) throw fehler('ungueltig', 'Kein Bild');
    if (blob.size > 2 * 1024 * 1024) throw fehler('grenze', 'Das Bild ist zu gross');
    return await new Promise((fertig, schief) => {
      const leser = new FileReader();
      leser.onload = () => fertig(String(leser.result));
      leser.onerror = () => schief(fehler('ungueltig', 'Bild konnte nicht gelesen werden'));
      leser.readAsDataURL(blob);
    });
  }

  /* --- Push-Meldungen --- */

  // Ohne Datenbank gibt es keinen Server, der Meldungen schicken koennte.
  // Die Methoden stehen trotzdem hier, damit beide Datenschichten
  // dieselben Methoden haben.
  async pushAnmelden() { return null; }
  async pushAbmelden() { return null; }

  // Ohne Datenbank gibt es nichts zu schuetzen.
  async turnstilePruefen() { return true; }

  async truckSpeichern(truckId, teil) {
    this.#meinTruckOderFehler(truckId);
    const t = this.db.trucks.find((x) => x.id === truckId);
    if (!t) throw fehler('nicht-gefunden', 'Truck nicht gefunden');

    const erlaubt = ['name', 'kueche', 'beschreibung', 'telefon', 'foto', 'zahlung', 'vorbestellung'];
    const admin = this.rolle() === 'admin';
    for (const [k, v] of Object.entries(teil || {})) {
      if (!erlaubt.includes(k) && !(admin && ['geprueft', 'ausgeblendet'].includes(k))) continue;
      if (k === 'name') {
        const n = begrenzen(v, 60);
        if (n.length < 2) throw fehler('ungueltig', 'Name ist zu kurz');
        t.name = n;
      } else if (k === 'kueche') t.kueche = begrenzen(v, 40);
      else if (k === 'beschreibung') t.beschreibung = begrenzen(v, 500);
      else if (k === 'telefon') t.telefon = begrenzen(v, 30);
      else if (k === 'zahlung') t.zahlung = (Array.isArray(v) ? v : []).filter((z) => ['bar', 'twint', 'karte'].includes(z));
      else t[k] = v;
    }
    this.#melden('trucks', t);
    return { ...t };
  }

  async menuPostenSpeichern(truckId, posten) {
    this.#meinTruckOderFehler(truckId);
    const name = begrenzen(posten?.name, 80);
    if (name.length < 2) throw fehler('ungueltig', 'Name des Gerichts fehlt');
    const preis = Math.round(Number(posten?.preis));
    if (!Number.isFinite(preis) || preis < 0 || preis > 50000) throw fehler('ungueltig', 'Preis liegt ausserhalb');

    if (posten.id) {
      const m = this.db.menuPosten.find((x) => x.id === posten.id && x.truckId === truckId);
      if (!m) throw fehler('nicht-gefunden', 'Gericht nicht gefunden');
      // Anders als bei einer echten Adresse aus dem Speicher ist das Foto
      // hier eine ganze data-Adresse (siehe fotoHochladen oben) und damit
      // laenger als 400 Zeichen. Die Grenze gilt nur fuer die Datenbank.
      Object.assign(m, {
        name, preis,
        beschreibung: begrenzen(posten.beschreibung, 200),
        verfuegbar: posten.verfuegbar !== false,
        foto: posten.foto || null
      });
      this.#melden('menu', m);
      return { ...m };
    }
    const eigene = this.db.menuPosten.filter((m) => m.truckId === truckId);
    if (eigene.length >= 60) throw fehler('grenze', 'Höchstens 60 Gerichte');
    const neu = {
      id: `${truckId}-m${zufallId(6)}`, truckId, name, preis,
      beschreibung: begrenzen(posten.beschreibung, 200),
      verfuegbar: posten.verfuegbar !== false,
      foto: posten.foto || null
    };
    this.db.menuPosten.push(neu);
    this.#melden('menu', neu);
    return { ...neu };
  }

  async menuPostenEntfernen(truckId, postenId) {
    this.#meinTruckOderFehler(truckId);
    const i = this.db.menuPosten.findIndex((m) => m.id === postenId && m.truckId === truckId);
    if (i < 0) throw fehler('nicht-gefunden', 'Gericht nicht gefunden');
    this.db.menuPosten.splice(i, 1);
    for (const t of this.db.tagesmenu) t.postenIds = t.postenIds.filter((id) => id !== postenId);
    this.#melden('menu', { entfernt: postenId });
  }

  async tagesmenuSetzen(truckId, tag, postenIds) {
    this.#meinTruckOderFehler(truckId);
    const eigene = new Set(this.db.menuPosten.filter((m) => m.truckId === truckId).map((m) => m.id));
    const ids = [...new Set(postenIds || [])].filter((id) => eigene.has(id));
    let e = this.db.tagesmenu.find((t) => t.truckId === truckId && t.tag === tag);
    if (!e) {
      e = { id: `tm-${truckId}-${tag}`, truckId, tag, postenIds: ids };
      this.db.tagesmenu.push(e);
    } else e.postenIds = ids;
    this.#melden('menu', e);
    return { ...e };
  }

  /**
   * Standort eines Trucks für einen Tag. Pro Platz und Tag nur ein Truck.
   * eintrag: { tag, spotId } oder { tag, adresse, lat, lon }, dazu von, bis, ausverkauft
   */
  async planSpeichern(truckId, eintrag) {
    this.#meinTruckOderFehler(truckId);
    const tag = String(eintrag?.tag || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(tag)) throw fehler('ungueltig', 'Tag fehlt');
    if (tag < isoTag()) throw fehler('ungueltig', 'Der Tag liegt in der Vergangenheit');

    const von = String(eintrag?.von || '');
    const bis = String(eintrag?.bis || '');
    if (!/^\d{2}:\d{2}$/.test(von) || !/^\d{2}:\d{2}$/.test(bis)) throw fehler('ungueltig', 'Zeiten fehlen');
    if (bis <= von) throw fehler('ungueltig', 'Bis muss nach Von liegen');

    let adresse, lat, lon, spotId = null;
    if (eintrag.spotId) {
      const spot = this.db.spots.find((s) => s.id === eintrag.spotId);
      if (!spot) throw fehler('nicht-gefunden', 'Platz nicht gefunden');
      // Ein Truck pro Platz und Tag.
      const besetzt = this.db.plan.find(
        (p) => p.spotId === spot.id && p.tag === tag && p.truckId !== truckId
      );
      if (besetzt) throw fehler('besetzt', 'Dieser Platz ist an diesem Tag schon vergeben');
      spotId = spot.id; adresse = spot.adresse; lat = spot.lat; lon = spot.lon;
    } else {
      adresse = begrenzen(eintrag?.adresse, 160);
      if (adresse.length < 4) throw fehler('ungueltig', 'Adresse fehlt');
      lat = Number(eintrag?.lat); lon = Number(eintrag?.lon);
      if (!(lat >= 45.6 && lat <= 47.9 && lon >= 5.8 && lon <= 10.6)) {
        throw fehler('ungueltig', 'Der Ort liegt nicht in der Schweiz');
      }
    }

    let p = this.db.plan.find((x) => x.truckId === truckId && x.tag === tag);
    const werte = { truckId, tag, spotId, adresse, lat, lon, von, bis, ausverkauft: !!eintrag.ausverkauft };
    if (p) Object.assign(p, werte);
    else { p = { id: `plan-${truckId}-${tag}`, ...werte }; this.db.plan.push(p); }
    this.#melden('plan', p);
    return { ...p };
  }

  async planEntfernen(truckId, tag) {
    this.#meinTruckOderFehler(truckId);
    const i = this.db.plan.findIndex((p) => p.truckId === truckId && p.tag === tag);
    if (i < 0) throw fehler('nicht-gefunden', 'Kein Standort an diesem Tag');
    this.db.plan.splice(i, 1);
    this.#melden('plan', { entfernt: `${truckId}-${tag}` });
  }

  /* --- Bewertungen und Meldungen --- */

  async reviews(truckId) {
    return this.db.reviews.filter((r) => r.truckId === truckId).map((r) => ({ ...r }));
  }

  async bewerten(truckId, sterne, text = '') {
    const id = this.nutzerId();
    if (!id || !this.angemeldet()) throw fehler('nicht-erlaubt', 'Nicht angemeldet');
    const n = Math.round(Number(sterne));
    if (!(n >= 1 && n <= 5)) throw fehler('ungueltig', 'Sterne von 1 bis 5');
    const abgeholt = this.db.bestellungen.some(
      (b) => b.kundeId === id && b.truckId === truckId && b.status === 'abgeholt'
    );
    if (!abgeholt) throw fehler('nicht-erlaubt', 'Bewerten erst nach einer abgeholten Bestellung');
    let r = this.db.reviews.find((x) => x.truckId === truckId && x.kundeId === id);
    if (r) Object.assign(r, { sterne: n, text: begrenzen(text, 400), zeit: new Date().toISOString() });
    else {
      r = { id: `rev-${zufallId(8)}`, truckId, kundeId: id, sterne: n, text: begrenzen(text, 400), zeit: new Date().toISOString() };
      this.db.reviews.push(r);
    }
    this.#melden('reviews', r);
    return { ...r };
  }

  async melden(truckId, grund, text = '') {
    if (!this.angemeldet()) throw fehler('nicht-erlaubt', 'Nicht angemeldet');
    const r = {
      id: `rep-${zufallId(8)}`, truckId, kundeId: this.nutzerId(),
      grund: begrenzen(grund, 60), text: begrenzen(text, 400), zeit: new Date().toISOString(), erledigt: false
    };
    if (r.grund.length < 2) throw fehler('ungueltig', 'Grund fehlt');
    this.db.reports.push(r);
    this.#melden('reports', r);
    return { ...r };
  }

  /* --- Admin --- */

  #adminOderFehler() {
    if (this.rolle() !== 'admin') throw fehler('nicht-erlaubt', 'Nur für Betreiber');
  }

  async reports() { this.#adminOderFehler(); return this.db.reports.map((r) => ({ ...r })); }

  async reportErledigt(id) {
    this.#adminOderFehler();
    const r = this.db.reports.find((x) => x.id === id);
    if (!r) throw fehler('nicht-gefunden', 'Meldung nicht gefunden');
    r.erledigt = true;
    this.#melden('reports', r);
    return { ...r };
  }

  async spotSpeichern(spot) {
    this.#adminOderFehler();
    const adresse = begrenzen(spot?.adresse, 160);
    if (adresse.length < 4) throw fehler('ungueltig', 'Adresse fehlt');
    const lat = Number(spot?.lat); const lon = Number(spot?.lon);
    if (!(lat >= 45.6 && lat <= 47.9 && lon >= 5.8 && lon <= 10.6)) {
      throw fehler('ungueltig', 'Der Ort liegt nicht in der Schweiz');
    }
    const art = SPOT_ARTEN[spot?.art] ? spot.art : 'baustelle';
    const personen = Math.max(0, Math.min(5000, Math.round(Number(spot?.personen) || 0)));
    if (spot.id) {
      const s = this.db.spots.find((x) => x.id === spot.id);
      if (!s) throw fehler('nicht-gefunden', 'Platz nicht gefunden');
      Object.assign(s, { adresse, art, personen, strom: !!spot.strom, lat, lon });
      this.#melden('spots', s);
      return { ...s };
    }
    const neu = { id: `spot-${zufallId(8)}`, adresse, art, personen, strom: !!spot.strom, lat, lon };
    this.db.spots.push(neu);
    this.#melden('spots', neu);
    return { ...neu };
  }

  async spotEntfernen(id) {
    this.#adminOderFehler();
    if (this.db.plan.some((p) => p.spotId === id && p.tag >= isoTag())) {
      throw fehler('besetzt', 'Dieser Platz ist noch belegt');
    }
    const i = this.db.spots.findIndex((s) => s.id === id);
    if (i < 0) throw fehler('nicht-gefunden', 'Platz nicht gefunden');
    this.db.spots.splice(i, 1);
    this.#melden('spots', { entfernt: id });
  }

  async truckPruefung(truckId, { geprueft, ausgeblendet }) {
    this.#adminOderFehler();
    const t = this.db.trucks.find((x) => x.id === truckId);
    if (!t) throw fehler('nicht-gefunden', 'Truck nicht gefunden');
    if (geprueft !== undefined) t.geprueft = !!geprueft;
    if (ausgeblendet !== undefined) t.ausgeblendet = !!ausgeblendet;
    this.#melden('trucks', t);
    return { ...t };
  }

  async beispielDatenEntfernen() {
    this.#adminOderFehler();
    const ids = new Set(this.db.trucks.filter((t) => t.beispiel).map((t) => t.id));
    this.db.trucks = this.db.trucks.filter((t) => !t.beispiel);
    this.db.menuPosten = this.db.menuPosten.filter((m) => !ids.has(m.truckId));
    this.db.plan = this.db.plan.filter((p) => !ids.has(p.truckId));
    this.db.tagesmenu = this.db.tagesmenu.filter((t) => !ids.has(t.truckId));
    this.#melden('trucks', { beispieleWeg: true });
  }

  /** Nur Demo: setzt alles zurück. */
  async zuruecksetzen() {
    ablage.weg(ABLAGE_SCHLUESSEL);
    this.db = konfig.beispielDaten ? beispielAufbauen() : leereDb();
    this.#melden('alles-neu', null);
  }

  /** Nur Demo: Ortssuche aus der mitgelieferten Liste. */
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

export { DemoDaten };
