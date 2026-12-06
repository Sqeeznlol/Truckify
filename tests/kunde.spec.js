import { test, expect } from './basis.js';

/** Wartet, bis die Liste der Trucks steht. */
async function startseite(page) {
  await page.goto('/index.html');
  await expect(page.locator('.truck-reihe, .kachel').first()).toBeVisible({ timeout: 15000 });
}

/** Der sichtbare Bereich: Seitenkarte auf dem Desktop, Blatt oder Vollseite auf dem Handy. */
function sicht(page) {
  return page.locator('#seiten-karte:visible, #blatt-rumpf:visible, #vollseite:not([hidden]) .seiten-rumpf');
}

test.describe('Kundenablauf', () => {
  test('Startseite zeigt Trucks und Karte', async ({ page }) => {
    const fehler = [];
    page.on('pageerror', (e) => fehler.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') fehler.push(m.text()); });

    await startseite(page);

    await expect(page).toHaveTitle(/Truckify/);
    await expect(page.locator('.truck-reihe, .kachel')).not.toHaveCount(0);
    await expect(page.locator('canvas').first()).toBeVisible();
    await expect(page.locator('.marker, .haufen').first()).toBeVisible({ timeout: 15000 });
    expect(fehler, `Fehler in der Konsole: ${fehler.join(' | ')}`).toHaveLength(0);
  });

  test('Die Karte zeigt die Trucks mit Namen, nicht das ganze Land', async ({ page }) => {
    await startseite(page);
    const marker = page.locator('.marker, .haufen').first();
    await expect(marker).toBeVisible({ timeout: 15000 });

    // Mindestens ein Truck steht mit seinem Namen auf der Karte.
    const namen = await page.locator('.marker .marker-name').allTextContents();
    const listeNamen = await page.locator(':is(.truck-reihe, .kachel) .truck-name').allTextContents();
    expect(namen.length + await page.locator('.haufen').count()).toBeGreaterThan(0);
    for (const n of namen) expect(listeNamen.map((x) => x.trim())).toContain(n.trim());

    // Alle Marker liegen im Bild, nichts haengt am Rand heraus.
    const feld = await page.locator('#karte').boundingBox();
    for (const m of await page.locator('.marker, .haufen').all()) {
      const r = await m.boundingBox();
      if (!r) continue;
      expect(r.x).toBeGreaterThanOrEqual(feld.x - 1);
      expect(r.x + r.width).toBeLessThanOrEqual(feld.x + feld.width + 1);
      expect(r.y).toBeGreaterThanOrEqual(feld.y - 1);
      expect(r.y + r.height).toBeLessThanOrEqual(feld.y + feld.height + 1);
    }
  });

  test('Nach dem Wegschieben führt ein Knopf zurück zu den Trucks', async ({ page }) => {
    await startseite(page);
    await expect(page.locator('.marker, .haufen').first()).toBeVisible({ timeout: 15000 });
    const zurueck = page.locator('.karte-zurueck');
    await expect(zurueck).toBeHidden();

    // Zweimal weit wegschieben, bis kein Truck mehr im freien Teil steht.
    const feld = await page.locator('#karte').boundingBox();
    const x = feld.x + feld.width - 40;
    const y = feld.y + Math.min(feld.height - 40, 240);
    for (let i = 0; i < 2; i++) {
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(feld.x + 40, y, { steps: 20 });
      await page.mouse.up();
      await page.waitForTimeout(900);
    }
    await expect(zurueck).toBeVisible();

    await zurueck.click();
    await page.waitForTimeout(1200);
    await expect(zurueck).toBeHidden();
  });

  test('Ohne Foto steht kein Platzhalter', async ({ page }) => {
    await startseite(page);
    // Die Beispiel-Trucks haben kein Foto. Dann steht in der Liste auch
    // kein graues Kaestchen, das nach einem Fehler aussieht.
    await expect(page.locator('.truck-reihe .truck-foto, .kachel-bild img')).toHaveCount(0);
    await page.locator('.truck-reihe, .kachel').first().click();
    await expect(page.locator('h1.t1')).toBeVisible();
    await expect(page.locator('.held')).toHaveCount(0);
  });

  test('Truck-Seite zeigt Tagesmenü und Standort', async ({ page }) => {
    await startseite(page);
    const name = await page.locator(':is(.truck-reihe, .kachel) .truck-name').first().textContent();
    await page.locator('.truck-reihe, .kachel').first().click();

    await expect(page.locator('h1.t1')).toHaveText(name.trim());
    await expect(page.getByRole('heading', { name: /Tagesmenü/ })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Standort heute' })).toBeVisible();
    await expect(page.locator('.menu-posten').first()).toBeVisible();
    await expect(page.getByRole('link', { name: 'Route anzeigen' })).toBeVisible();
  });

  test('Bestellen von der Auswahl bis zur Abholnummer', async ({ page }) => {
    await startseite(page);

    // Einen Truck finden, der jetzt offen ist und Vorbestellung erlaubt.
    const offene = page.locator('.truck-reihe, .kachel', { has: page.locator('.marke-offen, .kachel-offen') });
    await expect(offene.first()).toBeVisible();

    let gefunden = false;
    const anzahl = await offene.count();
    for (let i = 0; i < anzahl && !gefunden; i++) {
      await offene.nth(i).click();
      await expect(page.locator('h1.t1')).toBeVisible();
      const plus = page.locator('.menu-posten .mengen button', { hasText: '+' }).first();
      if (await plus.count()) { gefunden = true; break; }
      await page.goBack();
      await expect(page.locator('.truck-reihe, .kachel').first()).toBeVisible();
    }
    expect(gefunden, 'kein offener Truck mit Vorbestellung gefunden').toBe(true);

    // Zwei Gerichte in den Warenkorb
    const plus = page.locator('.menu-posten .mengen button', { hasText: '+' });
    // Bei null steht nur das Plus da, Minus und Zahl kommen mit dem ersten Stück.
    const erste = page.locator('.menu-posten .mengen').first();
    await expect(erste.locator('button', { hasText: '−' })).toBeHidden();
    await plus.nth(0).click();
    await expect(erste.locator('button', { hasText: '−' })).toBeVisible();
    await plus.nth(0).click();
    if (await plus.count() > 1) await plus.nth(1).click();

    await expect(page.locator('.korb-balken')).toBeVisible();
    await page.locator('.korb-balken button', { hasText: 'Warenkorb ansehen' }).click();

    // Warenkorb: ohne Konto geht es nicht weiter.
    await expect(page.getByRole('heading', { name: 'Zum Bestellen anmelden' })).toBeVisible();
    await page.locator('button', { hasText: 'Mit Google anmelden' }).click();

    await expect(page.getByRole('heading', { name: 'Abholung' })).toBeVisible();
    await expect(page.locator('.menu-posten')).not.toHaveCount(0);
    await page.locator('input[placeholder="Vorname"]').fill('Testine');
    await page.locator('textarea').fill('Ohne Zwiebeln, bitte.');

    const bestellen = page.locator('.korb-balken button', { hasText: 'Bestellen' });
    await expect(bestellen).toBeEnabled();
    await bestellen.click();

    // Verfolgen
    await expect(page.locator('.nummer')).toBeVisible({ timeout: 10000 });
    const nummer = await page.locator('.nummer').textContent();
    expect(Number(nummer)).toBeGreaterThan(100);
    await expect(page.getByText('Testine')).toBeVisible();
    await expect(page.getByText('Bestellt', { exact: true })).toBeVisible();
    await expect(page.getByText('Ohne Zwiebeln, bitte.')).toBeVisible();

    // Bestellung erscheint in der Liste
    await page.goto('/index.html#/bestellungen');
    await expect(page.getByRole('heading', { name: /^Offen/ })).toBeVisible();
    await expect(page.getByText(`#${nummer.trim()}`)).toBeVisible();
  });

  test('Preis und Total rechnet die Datenschicht', async ({ page }) => {
    await startseite(page);
    const ergebnis = await page.evaluate(async () => {
      const { daten } = await import('./js/data.js');
      await daten.anmeldenGoogle();
      const heute = new Date().toISOString().slice(0, 10);
      const eintraege = await daten.entdecken(heute);
      const passend = eintraege.find((e) => e.offen && e.truck.vorbestellung && e.menuVorschau.length);
      if (!passend) return { grund: 'kein offener Truck' };
      const posten = (await daten.tagesmenu(passend.truck.id, heute))[0];
      const plan = passend.plan;
      const zeit = new Date();
      zeit.setMinutes(zeit.getMinutes() + 20);

      // Gefälschter Preis im Entwurf darf nichts bewirken.
      const b = await daten.bestellen({
        truckId: passend.truck.id,
        posten: [{ menuPostenId: posten.id, menge: 2, preis: 1 }],
        abholzeit: zeit.toISOString(),
        vorname: 'Testine'
      });
      return { total: b.total, erwartet: posten.preis * 2, nummer: b.nummer, status: b.status };
    });
    expect(ergebnis.grund, ergebnis.grund || '').toBeUndefined();
    expect(ergebnis.total).toBe(ergebnis.erwartet);
    expect(ergebnis.status).toBe('neu');
  });

  test('Standort über Ortssuche setzen', async ({ page }) => {
    await startseite(page);
    await page.locator('.chip', { hasText: 'In der Nähe' }).first().click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.locator('#fenster-halter input[type="search"]').fill('Zug');
    await expect(page.locator('#fenster-halter .reihe', { hasText: 'Zug' }).first()).toBeVisible({ timeout: 10000 });
    await page.locator('#fenster-halter .reihe', { hasText: 'Zug' }).first().click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'In der Nähe' })).toBeVisible();
    await expect(page.locator('.truck-zeile').first()).toContainText(/\d+[,.]?\d*\s(m|km)/);
  });

  test('Hell und dunkel lassen sich umschalten', async ({ page }) => {
    await startseite(page);
    await page.goto('/index.html#/profil');
    await expect(page.getByRole('heading', { name: 'Darstellung' })).toBeVisible();
    await page.locator('.reihe', { hasText: 'Dunkel' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-thema', 'dunkel');
    await page.locator('.reihe', { hasText: 'Hell' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-thema', 'hell');
  });

  test('Suche und Filter grenzen die Liste ein', async ({ page }) => {
    await startseite(page);
    // Nur die Trucks von heute. Der Abschnitt "Morgen unterwegs" steht
    // darunter und wird vom Filter "Jetzt offen" nicht beruehrt.
    const heute = page.locator('.truck-reihe:not(.truck-reihe-morgen), .kachel:not(.kachel-morgen)');
    const alle = await heute.count();
    expect(alle).toBeGreaterThan(1);

    await page.locator('input[aria-label="Wägeli durchsuchen"]:visible').fill('kaffee');
    await expect(heute).toHaveCount(1);
    await expect(heute.first()).toContainText('Kaffeewagen');

    await page.locator('input[aria-label="Wägeli durchsuchen"]:visible').fill('gibtsnicht');
    await expect(page.locator('.truck-reihe, .kachel')).toHaveCount(0);
    const zurueck = page.getByRole('button', { name: 'Filter zurücksetzen' });
    await zurueck.scrollIntoViewIfNeeded();
    await zurueck.click();
    await expect(heute).toHaveCount(alle);

    await page.getByRole('button', { name: 'Jetzt offen' }).click();
    const offen = await heute.count();
    expect(offen).toBeGreaterThan(0);
    expect(offen).toBeLessThanOrEqual(alle);
    await expect(page.locator('.marke-offen, .kachel-offen')).toHaveCount(offen);
    await page.getByRole('button', { name: 'Jetzt offen' }).click();
    await expect(heute).toHaveCount(alle);
  });

  test('Merken schiebt den Truck in einen eigenen Abschnitt', async ({ page }) => {
    await startseite(page);
    const name = await page.locator(':is(.truck-reihe, .kachel) .truck-name').first().innerText();
    await page.locator('.truck-reihe, .kachel').first().click();
    await page.getByRole('button', { name: 'Merken' }).click();
    await expect(page.getByRole('button', { name: 'Gemerkt' })).toBeVisible();

    await page.goto('/index.html');
    await expect(page.getByRole('heading', { name: 'Gemerkt' })).toBeVisible({ timeout: 15000 });
    await expect(page.locator('.truck-reihe, .kachel').first()).toContainText(name);

    await page.locator('.truck-reihe, .kachel').first().click();
    await page.getByRole('button', { name: 'Gemerkt' }).click();
    await page.goto('/index.html');
    await expect(page.locator('.truck-reihe, .kachel').first()).toBeVisible({ timeout: 15000 });
    await expect(page.getByRole('heading', { name: 'Gemerkt' })).toHaveCount(0);
  });

  test('Die Leiste unten steht auf allen drei Reitern', async ({ page }) => {
    await startseite(page);
    for (const ziel of ['', 'bestellungen', 'profil']) {
      await page.goto(`/index.html#/${ziel}`);
      // Handy: Leiste unten. Desktop: Leiste oben, die Marke fuehrt zum Start.
      await expect(page.locator('#leiste a:visible', { hasText: 'Entdecken' })
        .or(page.locator('.oben-marke:visible')).first())
        .toBeVisible({ timeout: 15000 });
      await expect(page.locator('a[href="#/bestellungen"]:visible').first()).toBeVisible();
      await expect(page.locator('a[href="#/profil"]:visible').first()).toBeVisible();
    }
  });

  test('Der Pfeil zurück führt vom Portal wieder ins Profil', async ({ page }) => {
    await startseite(page);
    await page.goto('/index.html#/profil');
    await page.locator('.reihe', { hasText: 'Truck-Portal' }).first().click();
    await expect(page).toHaveURL(/#\/portal/);
    await page.locator('button[aria-label="Zurück"]:visible').first().click();
    await expect(page).toHaveURL(/#\/profil$/);
  });

  test('Ein unbekannter Truck meldet das einmal, nicht zweimal', async ({ page }) => {
    await startseite(page);
    await page.goto('/index.html#/truck/gibtsnicht');
    await expect(page.getByText('Wägeli nicht gefunden')).toHaveCount(1);
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  });

  test('Die Filterreihe zeigt an, dass seitwaerts mehr steht', async ({ page }) => {
    await startseite(page);
    const chips = page.locator('.chips');
    await expect(chips).toHaveAttribute('data-rand', /rechts|beide/);
  });

  test('Morgen unterwegs steht unter der Liste von heute', async ({ page }) => {
    await startseite(page);
    const morgen = page.locator('.truck-reihe-morgen, .kachel-morgen');
    await expect(morgen.first()).toBeVisible({ timeout: 15000 });
    // Diese Reihen sagen, dass es um morgen geht, und nicht "offen".
    await expect(morgen.first()).toContainText('Morgen');
    await expect(morgen.first().locator('.marke-offen, .kachel-offen')).toHaveCount(0);
    // Und sie stehen unter den Trucks von heute.
    const heute = page.locator('.truck-reihe:not(.truck-reihe-morgen), .kachel:not(.kachel-morgen)');
    const yHeute = (await heute.last().boundingBox()).y;
    const yMorgen = (await morgen.first().boundingBox()).y;
    expect(yMorgen).toBeGreaterThan(yHeute);
  });

  test('Die Bestellbedingungen stehen vor dem Bestellen', async ({ page }) => {
    await startseite(page);
    await page.locator('.truck-reihe:not(.truck-reihe-morgen), .kachel:not(.kachel-morgen)').first().click();
    await page.getByRole('button', { name: /eins mehr/ }).first().click();
    await page.locator('.korb-balken').first().click();
    await page.getByRole('button', { name: 'Mit Google anmelden' }).click();

    // Zahlungsart und Bedingungen stehen im Warenkorb, nicht erst danach.
    await expect(page.getByText('Zahlung vor Ort beim Wägeli')).toBeVisible();
    await page.getByRole('button', { name: 'Bestellbedingungen' }).click();
    await expect(page.getByRole('heading', { name: 'Bestellbedingungen' })).toBeVisible();
    await expect(page.getByText('vermittelt nur')).toBeVisible();
  });

  test('Rechtliche Seiten sind erreichbar', async ({ page }) => {
    await startseite(page);
    await page.goto('/index.html#/impressum');
    await expect(page.getByRole('heading', { name: 'Impressum' })).toBeVisible();
    await page.goto('/index.html#/datenschutz');
    await expect(page.getByRole('heading', { name: 'Datenschutz' })).toBeVisible();
    await page.goto('/index.html#/bedingungen');
    await expect(page.getByRole('heading', { name: 'Bestellbedingungen' })).toBeVisible();
  });
});

test('Nochmals bestellen füllt den Warenkorb mit der alten Bestellung', async ({ page }) => {
  await page.goto('/index.html');
  await expect(page.locator('.truck-reihe, .kachel').first()).toBeVisible({ timeout: 15000 });
  const b = await page.evaluate(async () => {
    const { daten } = await import('./js/data.js');
    await daten.anmeldenGoogle();
    const heute = new Date().toISOString().slice(0, 10);
    const eintraege = await daten.entdecken(heute);
    const passend = eintraege.find((e) => e.offen && e.truck.vorbestellung && e.menuVorschau.length);
    if (!passend) return null;
    const posten = (await daten.tagesmenu(passend.truck.id, heute))[0];
    const zeit = new Date();
    zeit.setMinutes(zeit.getMinutes() + 20);
    const neu = await daten.bestellen({
      truckId: passend.truck.id, posten: [{ menuPostenId: posten.id, menge: 2 }],
      abholzeit: zeit.toISOString(), vorname: 'Testine'
    });
    await daten.stornieren(neu.id);
    return { id: neu.id, truck: passend.truck.name };
  });
  expect(b, 'kein offener Truck für die Bestellung').not.toBeNull();

  await page.goto(`/index.html#/bestellung/${b.id}`);
  await page.getByRole('button', { name: 'Nochmals bestellen' }).click();
  await expect(page.locator('h1.t1')).toHaveText(b.truck);
  await expect(page.locator('.korb-balken button')).toContainText('Warenkorb ansehen');
  await expect(page.locator('.korb-knopf-zahl')).toHaveText('2');
});
