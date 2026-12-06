// Gemeinsame Grundlage aller Tests: Die App laeuft im Test immer gegen
// die Demo-Daten im Browser, nie gegen das echte Supabase-Projekt.
// Dazu wird konfig.js beim Laden mit leerer Supabase-Adresse ausgeliefert.
import { test as basis, expect } from '@playwright/test';

export const test = basis.extend({
  context: async ({ context }, use) => {
    // Auf dem Kontext, damit auch der Service Worker beim Vorladen die
    // Testfassung bekommt und nach einem Neuladen keine echte Adresse liefert.
    await context.route('**/js/konfig.js', async (route) => {
      const antwort = await route.fetch();
      const text = (await antwort.text())
        .replace(/(supabase:\s*\{[^}]*?)url:\s*'[^']*'/, "$1url: ''")
        .replace(/anonKey:\s*'[^']*'/, "anonKey: ''");
      await route.fulfill({ response: antwort, body: text });
    });
    await use(context);
  }
});

export { expect };
