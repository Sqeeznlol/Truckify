// Gemeinsame Grundlage aller Tests: Die App laeuft im Test immer gegen
// die Demo-Daten im Browser, nie gegen das echte Supabase-Projekt.
// Dazu wird konfig.js beim Laden mit leerer Supabase-Adresse ausgeliefert.
import { test as basis, expect } from '@playwright/test';

export const test = basis.extend({
  context: async ({ context }, use) => {
    // Auf dem Kontext, damit auch der Service Worker beim Vorladen die
    // Testfassung bekommt und nach einem Neuladen keine echte Adresse liefert.
    await context.route('**/js/konfig.js', async (route) => {
      // Schliesst der Test die Seite waehrend des Ladens, ist die Antwort
      // schon weg. Das ist kein Fehler der App.
      const antwort = await route.fetch().catch(() => null);
      if (!antwort) return;
      const roh = await antwort.text().catch(() => null);
      if (roh === null) return;
      const text = roh
        .replace(/(supabase:\s*\{[^}]*?)url:\s*'[^']*'/, "$1url: ''")
        .replace(/anonKey:\s*'[^']*'/, "anonKey: ''");
      await route.fulfill({ response: antwort, body: text }).catch(() => {});
    });
    await use(context);
  }
});

export { expect };
