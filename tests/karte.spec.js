import { test, expect } from './basis.js';

// Die Karte braucht Kacheln von einer fremden Adresse. Kommen sie nicht,
// muss die App trotzdem eine Karte zeigen.

test.describe('Karte', () => {
  test('Ohne Kacheln übernimmt die Ersatzkarte', async ({ page }) => {
    await page.route('**tiles.openfreemap.org/**', (r) => r.abort());
    await page.goto('/index.html');
    await expect(page.locator('.truck-reihe, .kachel').first()).toBeVisible({ timeout: 15000 });

    const ersatz = page.locator('.ersatz-karte');
    await expect(ersatz).toBeVisible({ timeout: 20000 });
    // Der Umriss der Schweiz und die Trucks darauf
    await expect(ersatz.locator('.ersatz-land')).toHaveCount(1);
    await expect(ersatz.locator('.ersatz-punkt, .ersatz-haufen').first()).toBeVisible();
    await expect(page.locator('.ersatz-nochmals')).toBeVisible();
    // GeoNames steht unter CC BY 4.0: die Nennung muss sichtbar sein.
    await expect(ersatz.locator('.ersatz-quelle')).toBeVisible();
    await expect(ersatz.locator('.ersatz-quelle')).toContainText('GeoNames');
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

    // Der Ausschnitt liegt auf den Trucks, also auf der Zentralschweiz.
    const namen = page.locator('.ersatz-schrift text');
    await expect(namen.filter({ hasText: 'Zug' }).first()).toBeVisible();
    await expect(namen.filter({ hasText: 'Luzern' }).first()).toBeVisible();
    expect(await namen.count()).toBeGreaterThanOrEqual(6);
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

  test('Die Ersatzkarte startet bei den Trucks und laesst sich herauszoomen', async ({ page }) => {
    await page.route('**tiles.openfreemap.org/**', (r) => r.abort());
    await page.goto('/index.html');
    await expect(page.locator('.ersatz-karte')).toBeVisible({ timeout: 20000 });

    const namen = () => page.locator('.ersatz-ort text').allTextContents();
    const weite = async () => Number((await page.locator('.ersatz-grund').getAttribute('viewBox')).split(' ')[2]);

    // Der Start liegt auf den Trucks, nicht auf dem ganzen Land (Breite 1000).
    const vorher = await namen();
    const weitVorher = await weite();
    expect(weitVorher).toBeLessThan(500);
    await expect(page.locator('.ersatz-punkt, .ersatz-haufen').first()).toBeVisible();

    // Herauszoomen zeigt mehr Land und andere Orte.
    for (let i = 0; i < 4; i++) await page.locator('.ersatz-zoom').last().click();
    await page.waitForTimeout(500);
    expect(await weite()).toBeGreaterThan(weitVorher * 1.5);
    const neu = (await namen()).filter((n) => !vorher.includes(n));
    expect(neu.length).toBeGreaterThanOrEqual(3);
  });

  test('Mit Kacheln bleibt die echte Karte', async ({ page }) => {
    await page.goto('/index.html');
    await expect(page.locator('.truck-reihe, .kachel').first()).toBeVisible({ timeout: 15000 });
    await expect(page.locator('.maplibregl-canvas').first()).toBeVisible({ timeout: 15000 });
    await expect(page.locator('.ersatz-karte')).toHaveCount(0);
  });
});
