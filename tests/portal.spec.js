import { test, expect } from './basis.js';

async function alsTruck(page) {
  await page.goto('/index.html#/portal');
  await expect(page.getByRole('heading', { name: 'Oder einen Beispiel-Truck ansehen' })).toBeVisible({ timeout: 15000 });
  const name = await page.locator('.feldkarte .reihe:visible').first().locator('.reihe-titel').first().textContent();
  await page.locator('.feldkarte .reihe:visible').first().click();
  await expect(page.locator('h1.t1')).toHaveText(name.trim());
  return name.trim();
}

/** Kleines Bild als Fantasiedatei, damit kein echtes Foto noetig ist. */
const PRUEFBILD = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEUlEQVR4nGM4YSOHFTEMLQkAfuxIgWg0Cn0AAAAASUVORK5CYII=',
  'base64'
);

test.describe('Truck-Portal', () => {
  test('Anmelden und Tabs öffnen', async ({ page }) => {
    await alsTruck(page);
    for (const tab of ['Tagesmenü', 'Standort', 'Profil', 'Bestellungen']) {
      await page.getByRole('tab', { name: tab }).click();
      await expect(page.getByRole('tab', { name: tab })).toHaveAttribute('aria-selected', 'true');
    }
  });

  test('Ein Truck trägt sich selbst ein und sieht die ersten Schritte', async ({ page }) => {
    await page.goto('/index.html#/portal');
    await page.getByRole('button', { name: 'Eigenes Wägeli eintragen' }).click({ timeout: 15000 });
    const fenster = page.locator('#fenster-halter');
    await fenster.getByPlaceholder('Zum Beispiel Rollende Pizzeria').fill('Fantasie Grill');
    await fenster.getByPlaceholder('Zum Beispiel Pizza').fill('Grill');

    // Pflichtfelder: ohne Telefon, E-Mail und Gericht geht es nicht.
    const eintragen = page.getByRole('button', { name: 'Wägeli eintragen', exact: true });
    await fenster.getByPlaceholder('Vorname und Nachname').fill('Fanta Sie');
    await eintragen.click();
    await expect(fenster.getByText('Telefonnummer fehlt')).toBeVisible();
    await fenster.getByPlaceholder('079 123 45 67').fill('079 000 00 00');
    await fenster.getByPlaceholder('name@beispiel.ch').fill('grill@beispiel.invalid');
    await eintragen.click();
    await expect(fenster.getByText('Mindestens ein Gericht mit Preis')).toHaveCount(2);
    await fenster.getByLabel('Name des Gerichts').first().fill('Bratwurst');
    await fenster.getByLabel('Preis in Franken').first().fill('9.50');
    await eintragen.click();

    // Danach geht der Standort von selbst auf: wo und wie lange.
    await expect(page.locator('#fenster-halter').getByText('Wie lange hier')).toBeVisible();
    await expect(page.locator('h1.t1')).toHaveText('Fantasie Grill');
    const zeit = page.locator('#fenster-halter select.feld').first();
    await expect(zeit).toHaveValue('11:00');
    await zeit.selectOption('07:00');
    await page.locator('#fenster-halter select.feld').nth(1).selectOption('20:00');
    await page.locator('#fenster-halter select.feld').nth(2).selectOption('3');
    await page.locator('.reihe', { hasText: 'Baustelle' }).first().click();
    await page.getByRole('button', { name: 'Speichern' }).click();
    await expect(page.getByText('07:00 bis 20:00').first()).toBeVisible();
    // Drei Tage am Stück. Ist der Platz an einem davon vergeben, fehlt nur
    // dieser; der Tag danach steht trotzdem unter «Später».
    await expect(page.locator('button.reihe', { hasText: '07:00 bis 20:00' }).first()).toBeVisible();

    // Die Gerichte aus dem Eintrag sind gleich im Angebot von heute.
    await page.getByRole('tab', { name: 'Tagesmenü' }).click();
    await expect(page.getByText('1 von 1 Gerichten im Angebot').first()).toBeVisible();
    await page.getByRole('button', { name: 'Gericht hinzufügen' }).click();
    await page.locator('input.feld:visible').nth(0).fill('Cervelat');
    await page.locator('input.feld[inputmode=decimal]').fill('8.50');
    await page.getByRole('button', { name: 'Speichern' }).click();
    await expect(page.getByText('2 von 2 Gerichten im Angebot').first()).toBeVisible();

    // Danach ist der Truck fuer Kunden da und die Liste verschwindet.
    await expect(page.getByRole('heading', { name: 'Erste Schritte' })).toHaveCount(0);
    // Ohne Foto kommt danach der Tipp, eines hochzuladen.
    await expect(page.getByText('Foto vom Truck hochladen')).toBeVisible();
    await page.goto('/index.html');
    await expect(page.locator('.truck-reihe, .kachel', { hasText: 'Fantasie Grill' }).first()).toBeVisible({ timeout: 15000 });
  });

  test('Der Ton bei neuer Bestellung lässt sich abschalten', async ({ page }) => {
    await alsTruck(page);
    const zeile = page.locator('.reihe', { hasText: 'Ton bei neuer Bestellung' }).first();
    await expect(zeile).toContainText('An');
    await zeile.click();
    await expect(page.locator('.reihe', { hasText: 'Ton bei neuer Bestellung' }).first()).toContainText('Aus');
    await page.reload();
    await expect(page.locator('.reihe', { hasText: 'Ton bei neuer Bestellung' }).first())
      .toContainText('Aus', { timeout: 15000 });
  });

  // Ein Truck steht oft die ganze Woche am selben Ort. Muesste er das
  // jeden Morgen neu eintragen, wuerde er es bald lassen.
  test('Ein Standort lässt sich auf weitere Tage übernehmen', async ({ page }) => {
    await alsTruck(page);
    await page.getByRole('tab', { name: 'Standort' }).click();
    await page.getByRole('button', { name: 'Für weitere Tage' }).first().click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    const frei = dialog.locator('.reihe', { hasText: 'Frei' });
    await frei.nth(0).click();
    await frei.nth(1).click();
    await dialog.getByRole('button', { name: 'Übernehmen' }).click();

    await expect(page.getByText('Für 2 weitere Tage eingetragen')).toBeVisible();
    const spaeter = page.getByRole('heading', { name: 'Später' })
      .locator('xpath=following-sibling::div[1]');
    await expect(spaeter.locator('.reihe')).toHaveCount(2);
  });

  test('Ein Tag nach morgen lässt sich eintragen', async ({ page }) => {
    await alsTruck(page);
    await page.getByRole('tab', { name: 'Standort' }).click();
    await page.getByRole('button', { name: 'Weiteren Tag eintragen' }).click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    // 14 Tage zur Auswahl, der erste ist uebermorgen.
    await expect(dialog.locator('select').first().locator('option')).toHaveCount(14);
    await dialog.locator('select').first().selectOption({ index: 2 });
    await dialog.locator('.reihe').first().click();
    await dialog.getByRole('button', { name: 'Speichern' }).click();

    await expect(page.getByText('Standort gespeichert')).toBeVisible();
    const spaeter = page.getByRole('heading', { name: 'Später' })
      .locator('xpath=following-sibling::div[1]');
    await expect(spaeter.locator('.reihe')).toHaveCount(1);
  });

  test('Der Kunde hört, wenn seine Bestellung bereit ist, aber nicht beim Öffnen', async ({ page }) => {
    await page.goto('/index.html');
    const folge = await page.evaluate(async () => {
      const s = await import('./js/signal.js');
      s.signalZuruecksetzen();
      return [
        s.statusWechselPruefen([{ id: 'a', status: 'neu' }]),
        s.statusWechselPruefen([{ id: 'a', status: 'neu' }]),
        s.statusWechselPruefen([{ id: 'a', status: 'angenommen' }]),
        s.statusWechselPruefen([{ id: 'a', status: 'bereit' }]),
        s.statusWechselPruefen([{ id: 'a', status: 'abgeholt' }]),
        s.statusWechselPruefen([{ id: 'a', status: 'abgeholt' }, { id: 'b', status: 'bereit' }])
      ];
    });
    expect(folge).toEqual([null, null, 'angenommen', 'bereit', null, null]);
  });

  test('Gericht anlegen, ändern und löschen', async ({ page }) => {
    await alsTruck(page);
    await page.getByRole('tab', { name: 'Tagesmenü' }).click();
    await page.getByRole('button', { name: 'Gericht hinzufügen' }).click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await dialog.locator('input[type="text"]').first().fill('Prüfgericht');
    await dialog.locator('input[inputmode="decimal"]').fill('13.40');
    await dialog.getByRole('button', { name: 'Speichern' }).click();

    await expect(page.getByText('Prüfgericht').first()).toBeVisible();
    await expect(page.getByText("CHF 13.40").first()).toBeVisible();

    await page.getByRole('heading', { name: 'Alle Gerichte' })
      .locator('xpath=following-sibling::div[1]')
      .locator('.reihe', { hasText: 'Prüfgericht' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.getByRole('dialog').getByRole('button', { name: 'Löschen' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Löschen' }).click();
    await expect(page.getByText('Prüfgericht')).toHaveCount(0);
  });

  test('Foto hochladen und wieder entfernen', async ({ page }) => {
    await alsTruck(page);
    await page.getByRole('tab', { name: 'Profil' }).click();

    await page.locator('input[type="file"]').setInputFiles({
      name: 'truck.png', mimeType: 'image/png', buffer: PRUEFBILD
    });

    const bild = page.locator('.foto-vorschau img');
    await expect(bild).toBeVisible({ timeout: 15000 });
    // Das Bild wird im Browser neu gerechnet, darum immer ein JPEG.
    await expect(bild).toHaveAttribute('src', /^data:image\/jpeg/);

    await page.getByRole('button', { name: 'Entfernen' }).click();
    await expect(page.locator('.foto-vorschau img')).toBeHidden();
  });

  test('Foto pro Gericht: hochladen, im Kundenmenü sehen, entfernen', async ({ page }) => {
    const name = await alsTruck(page);
    await page.getByRole('tab', { name: 'Tagesmenü' }).click();
    await page.getByRole('button', { name: 'Gericht hinzufügen' }).click();

    const anlegen = page.getByRole('dialog');
    await anlegen.locator('input[type="text"]').first().fill('Fotoburger');
    await anlegen.locator('input[inputmode="decimal"]').fill('14.00');
    // Neu angelegt, noch kein Foto moeglich: das Feld fehlt, der Hinweis steht da.
    await expect(anlegen.locator('input[type="file"]')).toHaveCount(0);
    await expect(anlegen.getByText('Ein Foto lässt sich hinzufügen, sobald das Gericht gespeichert ist.')).toBeVisible();
    await anlegen.getByRole('button', { name: 'Speichern' }).click();

    // Zum Hinzufuegen des Fotos das gespeicherte Gericht erneut oeffnen.
    await page.getByRole('heading', { name: 'Alle Gerichte' })
      .locator('xpath=following-sibling::div[1]')
      .locator('.reihe', { hasText: 'Fotoburger' }).click();
    const bearbeiten = page.getByRole('dialog');
    await expect(bearbeiten).toBeVisible();
    await bearbeiten.locator('input[type="file"]').setInputFiles({
      name: 'gericht.png', mimeType: 'image/png', buffer: PRUEFBILD
    });
    const bild = bearbeiten.locator('.foto-vorschau img');
    await expect(bild).toBeVisible({ timeout: 15000 });
    await expect(bild).toHaveAttribute('src', /^data:image\/jpeg/);
    await bearbeiten.getByRole('button', { name: 'Schliessen' }).click();

    // Die Liste im Portal zeigt die Miniatur sofort.
    await expect(
      page.locator('.reihe', { hasText: 'Fotoburger' }).locator('img')
    ).toBeVisible();

    // Auf der Truck-Seite sieht der Kunde dasselbe Foto im Tagesmenü.
    await page.goto('/index.html');
    await page.locator('.truck-reihe, .kachel', { hasText: name }).first().click();
    const menuFoto = page.locator('.menu-posten', { hasText: 'Fotoburger' }).locator('img.menu-foto');
    await expect(menuFoto).toBeVisible({ timeout: 15000 });

    // Entfernen klappt ebenso.
    await page.goto('/index.html#/portal');
    await page.getByRole('tab', { name: 'Tagesmenü' }).click();
    await page.getByRole('heading', { name: 'Alle Gerichte' })
      .locator('xpath=following-sibling::div[1]')
      .locator('.reihe', { hasText: 'Fotoburger' }).click();
    const weg = page.getByRole('dialog');
    await weg.getByRole('button', { name: 'Entfernen' }).click();
    await expect(weg.locator('.foto-vorschau img')).toBeHidden();
  });

  test('Standort auf einen Platz des Betreibers setzen', async ({ page }) => {
    await alsTruck(page);
    await page.getByRole('tab', { name: 'Standort' }).click();
    await page.getByRole('button', { name: 'Ändern' }).first().click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await dialog.getByRole('tab', { name: 'Platz des Betreibers' }).click();
    await dialog.locator('.feldkarte .reihe').first().click();
    const adresse = (await dialog.locator('.feldkarte .reihe').first().locator('.reihe-titel').first().textContent()).trim();
    await dialog.getByRole('button', { name: 'Speichern' }).click();

    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByText(adresse).first()).toBeVisible();
  });

  test('Bestellung annehmen und bereit melden', async ({ page }) => {
    // Zuerst als Kunde bestellen
    await page.goto('/index.html');
    await expect(page.locator('.truck-reihe, .kachel').first()).toBeVisible({ timeout: 15000 });

    const bestellt = await page.evaluate(async () => {
      const { daten } = await import('./js/data.js');
      await daten.anmeldenGoogle();
      const heute = new Date().toISOString().slice(0, 10);
      const eintraege = await daten.entdecken(heute);
      const passend = eintraege.find((e) => e.offen && e.truck.vorbestellung && e.menuVorschau.length);
      if (!passend) return null;
      const posten = (await daten.tagesmenu(passend.truck.id, heute))[0];
      const zeit = new Date();
      zeit.setMinutes(zeit.getMinutes() + 20);
      const b = await daten.bestellen({
        truckId: passend.truck.id,
        posten: [{ menuPostenId: posten.id, menge: 1 }],
        abholzeit: zeit.toISOString(),
        vorname: 'Testine'
      });
      return { truckName: passend.truck.name, nummer: b.nummer };
    });
    expect(bestellt, 'kein offener Truck für die Bestellung').not.toBeNull();

    await page.goto('/index.html#/portal');
    await expect(page.getByRole('heading', { name: 'Oder einen Beispiel-Truck ansehen' })).toBeVisible();
    await page.locator('.feldkarte .reihe', { hasText: bestellt.truckName }).first().click();

    await expect(page.getByText(`#${bestellt.nummer}`)).toBeVisible();
    await page.getByRole('button', { name: 'Annehmen' }).first().click();
    await expect(page.getByRole('button', { name: 'Bereit melden' }).first()).toBeVisible();
    await page.getByRole('button', { name: 'Bereit melden' }).first().click();
    await expect(page.getByRole('button', { name: 'Abgeholt' }).first()).toBeVisible();

    // Der Kunde sieht den neuen Status
    await page.goto('/index.html#/bestellungen');
    await expect(page.getByText('Bereit').first()).toBeVisible();
  });

  test('Der Pfeil zurück führt aus dem Portal heraus, auch vom ersten Reiter', async ({ page }) => {
    await page.goto('/index.html#/profil');
    await page.getByRole('button', { name: 'Als Inhaber anmelden' }).click();
    await page.locator('.feldkarte .reihe:visible').first().click();
    for (const tab of ['Profil', 'Standort', 'Tagesmenü', 'Bestellungen']) {
      await page.getByRole('tab', { name: tab }).click();
    }
    // Erst zurueck zur Truck-Auswahl, dann ins Profil. Die Reiter selbst
    // legen keinen Schritt im Verlauf an.
    await page.locator('button[aria-label="Zurück"]:visible').first().click();
    await expect(page).toHaveURL(/#\/portal$/);
    await page.locator('button[aria-label="Zurück"]:visible').first().click();
    await expect(page).toHaveURL(/#\/profil$/);
  });

  test('Der eigene Link steht im Portal', async ({ page }) => {
    await alsTruck(page);
    await page.getByRole('tab', { name: 'Profil' }).click();
    await expect(page.getByRole('heading', { name: 'Dein Link' })).toBeVisible({ timeout: 15000 });
    const link = await page.locator('.feldkarte', { hasText: '#/truck/' }).first().innerText();
    expect(link).toContain('#/truck/');
    await expect(page.getByRole('button', { name: 'Kopieren' })).toBeVisible();
  });

  test('QR-Code und Aushang zum Drucken', async ({ page }) => {
    await alsTruck(page);
    await page.getByRole('tab', { name: 'Profil' }).click();
    await expect(page.locator('.qr-bild svg')).toBeVisible({ timeout: 15000 });
    // Drucken nicht wirklich ausloesen, nur pruefen, was gedruckt wuerde.
    await page.evaluate(() => { window.print = () => { window.__gedruckt = true; }; });
    await page.getByRole('button', { name: 'Aushang drucken' }).click();
    expect(await page.evaluate(() => window.__gedruckt)).toBe(true);
    await page.emulateMedia({ media: 'print' });
    await expect(page.locator('#druck .druck-qr svg')).toBeVisible();
    await expect(page.locator('#druck .druck-url')).toContainText('#/truck/');
    await expect(page.locator('#seite')).toBeHidden();
  });
});

test.describe('Verwaltung', () => {
  test('Anmelden, Plätze und Trucks sehen', async ({ page }) => {
    await page.goto('/index.html#/admin');
    await page.getByRole('button', { name: 'Als Betreiber anmelden' }).click();
    await expect(page.getByRole('heading', { name: 'Verwaltung', level: 1 })).toBeVisible();
    await expect(page.locator('.feldkarte .reihe:visible').first()).toBeVisible();

    await page.getByRole('tab', { name: 'Trucks' }).click();
    await expect(page.getByText('Geprüft').first()).toBeVisible();

    await page.getByRole('tab', { name: 'Einstellungen' }).click();
    await expect(page.getByRole('button', { name: 'Beispiel-Daten entfernen' })).toBeVisible();
  });

  test('Liste aus Baugesuchen einlesen', async ({ page }) => {
    await page.goto('/index.html#/admin');
    await page.getByRole('button', { name: 'Als Betreiber anmelden' }).click();
    await page.getByRole('button', { name: 'Liste einlesen' }).click();

    const dialog = page.getByRole('dialog');
    await dialog.locator('textarea').fill(
      '# Fantasiedaten\n' +
      'Pruefweg 3, 6300 Zug; baustelle; 40; strom\n' +
      'Pruefgasse 9, 6330 Cham; zwischennutzung; 25\n' +
      'zu kurz\n'
    );
    await dialog.getByRole('button', { name: 'Einlesen' }).click();

    await expect(dialog.getByText('2 von 3 Zeilen sind bereit', { exact: false })).toBeVisible({ timeout: 15000 });
    await expect(dialog.getByText('Fehlt').first()).toBeVisible();

    await dialog.getByRole('button', { name: 'Plätze anlegen' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByText('Pruefweg 3, 6300 Zug')).toBeVisible();
    await expect(page.getByText('Pruefgasse 9, 6330 Cham')).toBeVisible();
  });

  test('Platz anlegen', async ({ page }) => {
    await page.goto('/index.html#/admin');
    await page.getByRole('button', { name: 'Als Betreiber anmelden' }).click();
    await page.getByRole('button', { name: 'Platz anlegen' }).click();

    const dialog = page.getByRole('dialog');
    await dialog.locator('input[type="text"]').first().fill('Prüfplatz 1, 6300 Zug');
    await dialog.locator('input[type="number"]').fill('42');
    // Punkt auf der Karte setzen
    await dialog.locator('.mini-karte canvas').click({ position: { x: 120, y: 100 } });
    await dialog.getByRole('button', { name: 'Speichern' }).click();

    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByText('Prüfplatz 1, 6300 Zug')).toBeVisible();
  });
});
