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

  test('Mit Kacheln bleibt die echte Karte', async ({ page }) => {
    await page.goto('/index.html');
    await expect(page.locator('.truck-reihe').first()).toBeVisible({ timeout: 15000 });
    await expect(page.locator('.maplibregl-canvas').first()).toBeVisible({ timeout: 15000 });
    await expect(page.locator('.ersatz-karte')).toHaveCount(0);
  });
});
