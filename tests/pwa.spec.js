import { test, expect } from './basis.js';

test.describe('Installierbar und offline', () => {
  test('Manifest ist gültig und vollständig', async ({ page, request }) => {
    await page.goto('/index.html');
    const href = await page.locator('link[rel=manifest]').getAttribute('href');
    expect(href).toBeTruthy();
    const antwort = await request.get(`/${href}`);
    expect(antwort.ok()).toBeTruthy();
    const m = await antwort.json();

    expect(m.name).toBeTruthy();
    expect(m.short_name.length).toBeLessThanOrEqual(12);
    expect(m.start_url).toBeTruthy();
    expect(m.display).toBe('standalone');
    expect(m.lang).toBe('de-CH');

    // Android verlangt 192 und 512, dazu ein maskierbares Symbol.
    const groessen = m.icons.map((i) => i.sizes);
    expect(groessen).toContain('192x192');
    expect(groessen).toContain('512x512');
    expect(m.icons.some((i) => i.purpose === 'maskable')).toBeTruthy();
  });

  test('Alle Symbole sind erreichbar', async ({ page, request }) => {
    await page.goto('/index.html');
    const m = await (await request.get('/manifest.webmanifest')).json();
    for (const i of m.icons) {
      const a = await request.get(`/${i.src}`);
      expect(a.ok(), `${i.src} fehlt`).toBeTruthy();
    }
    const apple = await page.locator('link[rel=apple-touch-icon]').getAttribute('href');
    expect((await request.get(`/${apple}`)).ok()).toBeTruthy();
  });

  test('iPhone-Angaben stehen im Kopf', async ({ page }) => {
    await page.goto('/index.html');
    await expect(page.locator('meta[name="apple-mobile-web-app-capable"]')).toHaveAttribute('content', 'yes');
    await expect(page.locator('meta[name="apple-mobile-web-app-title"]')).toHaveAttribute('content', 'Truckify');
    await expect(page.locator('meta[name="viewport"]')).toHaveAttribute('content', /viewport-fit=cover/);
  });

  test('Service Worker meldet sich an und füllt den Speicher', async ({ page }) => {
    await page.goto('/index.html');
    const bereit = await page.evaluate(async () => {
      const r = await navigator.serviceWorker.ready;
      return Boolean(r.active);
    });
    expect(bereit).toBeTruthy();

    await expect.poll(async () => page.evaluate(async () => {
      const namen = await caches.keys();
      if (!namen.length) return 0;
      const c = await caches.open(namen[0]);
      return (await c.keys()).length;
    }), { timeout: 15000 }).toBeGreaterThan(10);
  });

  test('Die App startet ohne Netz', async ({ page, context }) => {
    await page.goto('/index.html');
    await page.waitForFunction(async () => {
      const r = await navigator.serviceWorker.ready;
      if (!r.active) return false;
      const namen = await caches.keys();
      if (!namen.length) return false;
      const c = await caches.open(namen[0]);
      return (await c.keys()).length > 10;
    }, null, { timeout: 15000 });

    await context.setOffline(true);
    await page.reload();
    await expect(page.locator('#blatt-rumpf, #seiten-karte')).not.toHaveCount(0);
    await expect(page.getByText('Heute unterwegs')).toBeVisible({ timeout: 10000 });
    await context.setOffline(false);
  });
});

test.describe('Bereit für den Start', () => {
  // Der sichtbare Bereich: Seitenkarte auf dem Desktop, Blatt oder Vollseite auf dem Handy.
  const sicht = (page) =>
    page.locator('#seiten-karte:visible, #blatt-rumpf:visible, #vollseite:not([hidden]) .seiten-rumpf, #breitseite:not([hidden]) .breit-rumpf');

  test('Impressum und Datenschutz sind vom Profil aus erreichbar', async ({ page }) => {
    await page.goto('/index.html#/profil');
    await expect(sicht(page).getByText('Rechtliches')).toBeVisible({ timeout: 15000 });

    await sicht(page).locator('.reihe-titel', { hasText: /^Impressum$/ }).click();
    await expect(page.getByRole('heading', { name: 'Impressum', level: 1 })).toBeVisible();
    await expect(sicht(page).getByText('Verantwortlich')).toBeVisible();

    await page.goto('/index.html#/datenschutz');
    await expect(page.getByRole('heading', { name: 'Datenschutz', level: 1 })).toBeVisible();
    await expect(sicht(page).getByText('Kartenkacheln')).toBeVisible();
  });

  test('Die Verwaltung zeigt, was bis zum Start fehlt', async ({ page }) => {
    await page.goto('/index.html#/admin');
    await sicht(page).getByRole('button', { name: 'Als Betreiber anmelden' }).click();
    await page.goto('/index.html#/admin/einstellungen');
    await expect(sicht(page).getByText('Bereit für den Start')).toBeVisible({ timeout: 15000 });
    for (const punkt of ['Datenbank und Anmeldung', 'Impressum', 'Betreiber-Zugang', 'Eigene Adresse']) {
      await expect(sicht(page).locator('.reihe-titel', { hasText: punkt }).first()).toBeVisible();
    }
  });

  test('Eine unbekannte Adresse zeigt die App, keine Fehlerseite des Servers', async ({ page }) => {
    await page.goto('/index.html#/gibtesnicht');
    await expect(sicht(page).locator('.leer .t3')).toHaveText('Seite nicht gefunden', { timeout: 15000 });
    await sicht(page).getByRole('button', { name: 'Zur Übersicht' }).click();
    await expect(page.locator('.truck-reihe, .kachel').first()).toBeVisible({ timeout: 15000 });
  });
});
