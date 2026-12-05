import { test, expect } from '@playwright/test';

// Die Karte braucht Kacheln von einer fremden Adresse. Kommen sie nicht,
// muss die App trotzdem eine Karte zeigen.

test.describe('Karte', () => {
  test('Ohne Kacheln übernimmt die Ersatzkarte', async ({ page }) => {
    await page.route('**tiles.openfreemap.org/**', (r) => r.abort());
    await page.goto('/index.html');
    await expect(page.locator('.truck-reihe').first()).toBeVisible({ timeout: 15000 });

    const ersatz = page.locator('.ersatz-karte');
    await expect(ersatz).toBeVisible({ timeout: 20000 });
    // Der Umriss der Schweiz und die Trucks darauf
    await expect(ersatz.locator('.ersatz-land')).toHaveCount(1);
    await expect(ersatz.locator('.ersatz-punkt, .ersatz-haufen').first()).toBeVisible();
    await expect(page.locator('.ersatz-nochmals')).toBeVisible();
  });

  test('Ein Haufen legt sich beim Tippen auseinander', async ({ page }) => {
    await page.route('**tiles.openfreemap.org/**', (r) => r.abort());
    await page.goto('/index.html');
    await expect(page.locator('.ersatz-karte')).toBeVisible({ timeout: 20000 });

    const haufen = page.locator('.ersatz-haufen').first();
    if (!(await haufen.count())) test.skip(true, 'kein Haufen bei dieser Breite');
    const anzahl = Number(await haufen.textContent());
    const vorher = await page.locator('.ersatz-punkt').count();
    await haufen.click();
    await expect(page.locator('.ersatz-punkt')).toHaveCount(vorher + anzahl);
  });

  test('Die Ersatzkarte beschriftet Orte und Seen', async ({ page }) => {
    await page.route('**tiles.openfreemap.org/**', (r) => r.abort());
    await page.goto('/index.html');
    await expect(page.locator('.ersatz-karte')).toBeVisible({ timeout: 20000 });

    const namen = page.locator('.ersatz-schrift text');
    await expect(namen.filter({ hasText: 'Zürich' }).first()).toBeVisible();
    await expect(namen.filter({ hasText: 'Genève' }).first()).toBeVisible();
    await expect(page.locator('.ersatz-wasser text').first()).toBeVisible();
    // Nichts darf ueber den Rand hinausragen: angeschnittene Namen sehen
    // nach einem Fehler aus.
    const feld = await page.locator('.ersatz-karte').boundingBox();
    for (const k of await namen.all()) {
      const r = await k.boundingBox();
      if (!r) continue;
      expect(r.x).toBeGreaterThanOrEqual(feld.x - 1);
      expect(r.x + r.width).toBeLessThanOrEqual(feld.x + feld.width + 1);
    }
  });

  test('Naeher zeigt feinere Orte', async ({ page }) => {
    await page.route('**tiles.openfreemap.org/**', (r) => r.abort());
    await page.goto('/index.html');
    await expect(page.locator('.ersatz-karte')).toBeVisible({ timeout: 20000 });

    const namen = () => page.locator('.ersatz-ort text').allTextContents();
    const vorher = await namen();
    const weite = async () => Number((await page.locator('.ersatz-grund').getAttribute('viewBox')).split(' ')[2]);
    const weitVorher = await weite();

    for (let i = 0; i < 4; i++) await page.locator('.ersatz-zoom').first().click();
    await page.waitForTimeout(500);

    expect(await weite()).toBeLessThan(weitVorher / 3);
    // Naeher dran stehen kleinere Orte, die vorher keinen Platz hatten.
    const neu = (await namen()).filter((n) => !vorher.includes(n));
    expect(neu.length).toBeGreaterThanOrEqual(3);
  });

  test('Mit Kacheln bleibt die echte Karte', async ({ page }) => {
    await page.goto('/index.html');
    await expect(page.locator('.truck-reihe').first()).toBeVisible({ timeout: 15000 });
    await expect(page.locator('.maplibregl-canvas').first()).toBeVisible({ timeout: 15000 });
    await expect(page.locator('.ersatz-karte')).toHaveCount(0);
  });
});
