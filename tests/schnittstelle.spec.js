import { test, expect } from '@playwright/test';

/**
 * Beide Umsetzungen der Datenschicht müssen dieselbe Schnittstelle
 * haben. Sonst bricht die Oberfläche, sobald die Konfiguration
 * umgestellt wird, und das fiele erst online auf.
 */
test.describe('Datenschicht', () => {
  test('Demo und Supabase haben dieselben Methoden', async ({ page }) => {
    await page.goto('/index.html');

    const { nurDemo, nurSupabase, anzahl } = await page.evaluate(async () => {
      const [demo, sb] = await Promise.all([
        import('./js/data-demo.js'),
        import('./js/data-supabase.js')
      ]);
      // Eigene Methoden der Klasse, ohne die privaten mit #.
      const namen = (K) => new Set(
        Object.getOwnPropertyNames(K.prototype)
          .filter((n) => n !== 'constructor' && typeof K.prototype[n] === 'function')
      );
      const d = namen(demo.DemoDaten);
      const s = namen(sb.SupabaseDaten);
      return {
        nurDemo: [...d].filter((n) => !s.has(n)).sort(),
        nurSupabase: [...s].filter((n) => !d.has(n)).sort(),
        anzahl: d.size
      };
    });

    expect(nurDemo, 'Supabase fehlen Methoden der Demo').toEqual([]);
    expect(nurSupabase, 'Der Demo fehlen Methoden von Supabase').toEqual([]);
    expect(anzahl).toBeGreaterThan(30);
  });

  test('Das Supabase-Modul lädt und baut einen Client', async ({ page }) => {
    await page.goto('/index.html');

    const ergebnis = await page.evaluate(async () => {
      const { createClient } = await import('./lib/supabase.js');
      // Erfundene Adresse mit erfundenem Schlüssel: es wird nichts
      // gesendet, nur der Client gebaut.
      const c = createClient('https://beispiel.supabase.co', 'test-schluessel-ohne-wirkung');
      return {
        hatAuth: typeof c.auth?.signInAnonymously === 'function',
        hatFrom: typeof c.from === 'function',
        hatRpc: typeof c.rpc === 'function',
        hatStorage: typeof c.storage?.from === 'function',
        hatKanal: typeof c.channel === 'function'
      };
    });

    expect(ergebnis).toEqual({
      hatAuth: true, hatFrom: true, hatRpc: true, hatStorage: true, hatKanal: true
    });
  });

  test('Ohne Supabase-Adresse läuft die Demo', async ({ page }) => {
    await page.goto('/index.html');
    const art = await page.evaluate(async () => {
      const m = await import('./js/data.js');
      return { mitDatenbank: m.mitDatenbank, klasse: m.daten.constructor.name };
    });
    expect(art).toEqual({ mitDatenbank: false, klasse: 'DemoDaten' });
  });
});
