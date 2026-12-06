import { test, expect } from './basis.js';

// Die Regeln, die in Phase 2 die Datenbank erzwingen muss.
// Hier geprüft gegen die Demo-Umsetzung der Datenschnittstelle.

async function bereit(page) {
  await page.goto('/index.html');
  await expect(page.locator('.truck-reihe, .kachel').first()).toBeVisible({ timeout: 15000 });
}

/** Führt Code mit der Datenschicht aus und gibt Fehlercode statt Ausnahme zurück. */
async function pruefe(page, körper) {
  return page.evaluate(async (quelle) => {
    const { daten } = await import('./js/data.js');
    const heute = new Date().toISOString().slice(0, 10);
    const f = new Function('daten', 'heute', `return (async () => { ${quelle} })()`);
    try {
      const wert = await f(daten, heute);
      return { ok: true, wert };
    } catch (e) {
      return { ok: false, code: e.code || 'ohne-code', text: e.message };
    }
  }, körper);
}

test.describe('Regeln der Datenschicht', () => {
  test.beforeEach(async ({ page }) => {
    await bereit(page);
    await page.evaluate(async () => {
      const { daten } = await import('./js/data.js');
      await daten.zuruecksetzen();
      await daten.abmelden();
      // Bestellen und bewerten geht nur mit Konto. Die Regeln darunter
      // werden mit angemeldetem Konto geprueft.
      await daten.anmeldenGoogle();
    });
  });

  test('Bestellen ohne Konto scheitert', async ({ page }) => {
    const e = await pruefe(page, `
      const eintraege = await daten.entdecken(heute);
      const p = eintraege.find((x) => x.offen && x.truck.vorbestellung && x.menuVorschau.length);
      const posten = (await daten.tagesmenu(p.truck.id, heute))[0];
      const zeit = new Date(); zeit.setMinutes(zeit.getMinutes() + 20);
      await daten.abmelden();
      return await daten.bestellen({ truckId: p.truck.id, posten: [{ menuPostenId: posten.id, menge: 1 }],
        abholzeit: zeit.toISOString(), vorname: 'Testine' });
    `);
    expect(e.ok).toBe(false);
    expect(e.code).toBe('nicht-erlaubt');
  });

  test('Fremden Truck ändern scheitert', async ({ page }) => {
    const e = await pruefe(page, `
      const trucks = await daten.trucks();
      await daten.anmelden('truck', trucks[0].id);
      return await daten.truckSpeichern(trucks[1].id, { name: 'Übernommen' });
    `);
    expect(e.ok).toBe(false);
    expect(e.code).toBe('nicht-erlaubt');
  });

  test('Fremde Bestellung lesen scheitert', async ({ page }) => {
    const e = await pruefe(page, `
      const eintraege = await daten.entdecken(heute);
      const p = eintraege.find((x) => x.offen && x.truck.vorbestellung && x.menuVorschau.length);
      const posten = (await daten.tagesmenu(p.truck.id, heute))[0];
      const zeit = new Date(); zeit.setMinutes(zeit.getMinutes() + 20);
      const b = await daten.bestellen({ truckId: p.truck.id, posten: [{ menuPostenId: posten.id, menge: 1 }],
        abholzeit: zeit.toISOString(), vorname: 'Testine' });
      // Als anderer Truck anmelden und die fremde Bestellung lesen
      const trucks = await daten.trucks();
      const fremd = trucks.find((t) => t.id !== p.truck.id);
      await daten.anmelden('truck', fremd.id);
      return await daten.truckBestellungen(p.truck.id);
    `);
    expect(e.ok).toBe(false);
    expect(e.code).toBe('nicht-erlaubt');
  });

  test('Gefälschter Preis wird nicht übernommen', async ({ page }) => {
    const e = await pruefe(page, `
      const eintraege = await daten.entdecken(heute);
      const p = eintraege.find((x) => x.offen && x.truck.vorbestellung && x.menuVorschau.length);
      const posten = (await daten.tagesmenu(p.truck.id, heute))[0];
      const zeit = new Date(); zeit.setMinutes(zeit.getMinutes() + 20);
      const b = await daten.bestellen({
        truckId: p.truck.id,
        posten: [{ menuPostenId: posten.id, menge: 2, preis: 1, name: 'Gratis' }],
        abholzeit: zeit.toISOString(), vorname: 'Testine', total: 2, nummer: 1
      });
      return { total: b.total, erwartet: posten.preis * 2, name: b.posten[0].name, echterName: posten.name, nummer: b.nummer };
    `);
    expect(e.ok).toBe(true);
    expect(e.wert.total).toBe(e.wert.erwartet);
    expect(e.wert.name).toBe(e.wert.echterName);
    expect(e.wert.nummer).toBeGreaterThan(100);
  });

  test('Platz doppelt buchen scheitert', async ({ page }) => {
    const e = await pruefe(page, `
      const trucks = await daten.trucks();
      const spots = await daten.spots();
      const morgen = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
      await daten.anmelden('truck', trucks[0].id);
      await daten.planSpeichern(trucks[0].id, { tag: morgen, spotId: spots[0].id, von: '11:00', bis: '14:00' });
      await daten.anmelden('truck', trucks[1].id);
      return await daten.planSpeichern(trucks[1].id, { tag: morgen, spotId: spots[0].id, von: '11:00', bis: '14:00' });
    `);
    expect(e.ok).toBe(false);
    expect(e.code).toBe('besetzt');
  });

  test('Mehr als drei offene Bestellungen scheitern', async ({ page }) => {
    const e = await pruefe(page, `
      const eintraege = await daten.entdecken(heute);
      const zeit = new Date(); zeit.setMinutes(zeit.getMinutes() + 20);
      // Nur Trucks, die zur Abholzeit noch stehen. Sonst scheitert die
      // Bestellung kurz vor Ladenschluss an der Zeit statt an der Grenze.
      const hhmm = String(zeit.getHours()).padStart(2, '0') + ':' + String(zeit.getMinutes()).padStart(2, '0');
      const offene = eintraege.filter((x) => x.offen && x.truck.vorbestellung && x.menuVorschau.length
        && x.plan && x.plan.bis > hhmm);
      let gezaehlt = 0;
      for (let i = 0; i < 4; i++) {
        const p = offene[i % offene.length];
        const posten = (await daten.tagesmenu(p.truck.id, heute))[0];
        await daten.bestellen({ truckId: p.truck.id, posten: [{ menuPostenId: posten.id, menge: 1 }],
          abholzeit: zeit.toISOString(), vorname: 'Testine' });
        gezaehlt++;
      }
      return gezaehlt;
    `);
    expect(e.ok).toBe(false);
    expect(e.code).toBe('grenze');
  });

  test('Fremden Statuswechsel setzen scheitert', async ({ page }) => {
    const e = await pruefe(page, `
      const eintraege = await daten.entdecken(heute);
      const p = eintraege.find((x) => x.offen && x.truck.vorbestellung && x.menuVorschau.length);
      const posten = (await daten.tagesmenu(p.truck.id, heute))[0];
      const zeit = new Date(); zeit.setMinutes(zeit.getMinutes() + 20);
      const b = await daten.bestellen({ truckId: p.truck.id, posten: [{ menuPostenId: posten.id, menge: 1 }],
        abholzeit: zeit.toISOString(), vorname: 'Testine' });
      return await daten.statusSetzen(b.id, 'abgeholt');
    `);
    expect(e.ok).toBe(false);
    expect(e.code).toBe('nicht-erlaubt');
  });

  test('Unmöglicher Statuswechsel scheitert', async ({ page }) => {
    const e = await pruefe(page, `
      const eintraege = await daten.entdecken(heute);
      const p = eintraege.find((x) => x.offen && x.truck.vorbestellung && x.menuVorschau.length);
      const posten = (await daten.tagesmenu(p.truck.id, heute))[0];
      const zeit = new Date(); zeit.setMinutes(zeit.getMinutes() + 20);
      const b = await daten.bestellen({ truckId: p.truck.id, posten: [{ menuPostenId: posten.id, menge: 1 }],
        abholzeit: zeit.toISOString(), vorname: 'Testine' });
      await daten.anmelden('truck', p.truck.id);
      return await daten.statusSetzen(b.id, 'abgeholt');
    `);
    expect(e.ok).toBe(false);
    expect(e.code).toBe('ungueltig');
  });

  test('Gericht ausserhalb des Tagesmenüs scheitert', async ({ page }) => {
    const e = await pruefe(page, `
      const eintraege = await daten.entdecken(heute);
      const p = eintraege.find((x) => x.offen && x.truck.vorbestellung && x.menuVorschau.length);
      const imMenu = new Set((await daten.tagesmenu(p.truck.id, heute)).map((m) => m.id));
      const alle = await daten.menu(p.truck.id);
      const draussen = alle.find((m) => !imMenu.has(m.id));
      if (!draussen) return 'kein Gericht ausserhalb';
      const zeit = new Date(); zeit.setMinutes(zeit.getMinutes() + 20);
      return await daten.bestellen({ truckId: p.truck.id, posten: [{ menuPostenId: draussen.id, menge: 1 }],
        abholzeit: zeit.toISOString(), vorname: 'Testine' });
    `);
    expect(e.ok).toBe(false);
    expect(e.code).toBe('ungueltig');
  });

  test('Abholzeit ausserhalb der Standzeit scheitert', async ({ page }) => {
    const e = await pruefe(page, `
      const eintraege = await daten.entdecken(heute);
      const p = eintraege.find((x) => x.offen && x.truck.vorbestellung && x.menuVorschau.length);
      const posten = (await daten.tagesmenu(p.truck.id, heute))[0];
      const zeit = new Date(); zeit.setDate(zeit.getDate() + 1);
      return await daten.bestellen({ truckId: p.truck.id, posten: [{ menuPostenId: posten.id, menge: 1 }],
        abholzeit: zeit.toISOString(), vorname: 'Testine' });
    `);
    expect(e.ok).toBe(false);
    expect(e.code).toBe('ungueltig');
  });

  test('Bewerten ohne abgeholte Bestellung scheitert', async ({ page }) => {
    const e = await pruefe(page, `
      const trucks = await daten.trucks();
      return await daten.bewerten(trucks[0].id, 5, 'Super');
    `);
    expect(e.ok).toBe(false);
    expect(e.code).toBe('nicht-erlaubt');
  });

  test('Verwaltung nur für den Betreiber', async ({ page }) => {
    const e = await pruefe(page, `return await daten.reports();`);
    expect(e.ok).toBe(false);
    expect(e.code).toBe('nicht-erlaubt');
  });

  test('Fremder Text wird maskiert angezeigt', async ({ page }) => {
    await page.evaluate(async () => {
      const { daten } = await import('./js/data.js');
      const trucks = await daten.trucks();
      await daten.anmelden('truck', trucks[0].id);
      await daten.truckSpeichern(trucks[0].id, { name: '<img src=x onerror=alert(1)>Böse' });
      await daten.abmelden();
    });
    await page.goto('/index.html');
    await expect(page.getByText('<img src=x onerror=alert(1)>Böse').first()).toBeVisible({ timeout: 15000 });
    expect(await page.locator(':is(.truck-reihe, .kachel) img[src="x"]').count()).toBe(0);
  });

  test('Preis ausserhalb des Bereichs scheitert', async ({ page }) => {
    const e = await pruefe(page, `
      const trucks = await daten.trucks();
      await daten.anmelden('truck', trucks[0].id);
      return await daten.menuPostenSpeichern(trucks[0].id, { name: 'Zu teuer', preis: 999999 });
    `);
    expect(e.ok).toBe(false);
    expect(e.code).toBe('ungueltig');
  });

  test('Standort ausserhalb der Schweiz scheitert', async ({ page }) => {
    const e = await pruefe(page, `
      const trucks = await daten.trucks();
      await daten.anmelden('truck', trucks[0].id);
      return await daten.planSpeichern(trucks[0].id, {
        tag: heute, adresse: 'Times Square, New York', lat: 40.758, lon: -73.985, von: '11:00', bis: '14:00'
      });
    `);
    expect(e.ok).toBe(false);
    expect(e.code).toBe('ungueltig');
  });
});
