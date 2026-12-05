import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const wurzel = join(dirname(fileURLToPath(import.meta.url)), '..');
const lies = (p) => readFileSync(join(wurzel, p), 'utf8');

const sql = lies('supabase/01_schema.sql') + lies('supabase/03_funktionen.sql') + lies('supabase/05_push.sql');
const client = lies('app/js/data-supabase.js');

/**
 * Gegen das echte Supabase kann hier nichts laufen. Diese Prüfungen
 * vergleichen stattdessen die Namen im Client mit dem SQL. Sie fangen
 * Tippfehler, die sonst erst online auffallen würden.
 */
test.describe('Client passt zum SQL', () => {
  test('Jeder rpc-Aufruf trifft eine Funktion mit ihren Parametern', () => {
    // create function public.name(p_eins type, p_zwei type ...)
    const ausSql = new Map();
    const re = /create or replace function public\.(\w+)\s*\(([^)]*)\)/g;
    for (const t of sql.matchAll(re)) {
      const namen = [...t[2].matchAll(/\b(p_\w+)\s/g)].map((m) => m[1]);
      ausSql.set(t[1], new Set(namen));
    }
    expect(ausSql.size, 'Funktionen im SQL gefunden').toBeGreaterThan(5);

    // this.sb.rpc('name', { p_eins: ..., p_zwei: ... })
    const aufrufe = [...client.matchAll(/\.rpc\('(\w+)',\s*\{([^}]*(?:\{[^}]*\}[^}]*)*)\}/g)];
    expect(aufrufe.length, 'rpc-Aufrufe im Client gefunden').toBeGreaterThan(4);

    for (const [, name, rumpf] of aufrufe) {
      expect(ausSql.has(name), `Funktion ${name} fehlt im SQL`).toBe(true);
      const erlaubt = ausSql.get(name);
      const benutzt = [...rumpf.matchAll(/(^|[\s,{])(p_\w+)\s*:/g)].map((m) => m[2]);
      for (const p of benutzt) {
        expect(erlaubt.has(p), `${name} kennt den Parameter ${p} nicht`).toBe(true);
      }
    }
  });

  test('Jede angesprochene Tabelle gibt es', () => {
    const tabellen = new Set(
      [...sql.matchAll(/create table if not exists public\.(\w+)/g)].map((m) => m[1])
    );
    const benutzt = new Set([...client.matchAll(/\.from\('(\w+)'\)/g)].map((m) => m[1]));
    // storage-Eimer sind keine Tabellen.
    benutzt.delete('truck-fotos');

    for (const t of benutzt) {
      expect(tabellen.has(t), `Tabelle ${t} gibt es im Schema nicht`).toBe(true);
    }
    expect(benutzt.size).toBeGreaterThan(5);
  });

  test('Jede angesprochene Spalte gibt es', () => {
    // Spalten je Tabelle aus den create-table-Bloecken lesen.
    const spalten = new Map();
    for (const t of sql.matchAll(/create table if not exists public\.(\w+)\s*\(([\s\S]*?)\n\);/g)) {
      const namen = new Set();
      for (const zeile of t[2].split('\n')) {
        const m = zeile.match(/^\s{2}(\w+)\s+[a-z]/);
        if (m && !['check', 'primary', 'unique', 'foreign', 'constraint'].includes(m[1])) {
          namen.add(m[1]);
        }
      }
      spalten.set(t[1], namen);
    }

    // .from('tabelle') ... .eq('spalte', ...) bis zum naechsten .from(
    const stuecke = client.split(/\.from\('/).slice(1);
    let geprueft = 0;
    for (const stueck of stuecke) {
      const tabelle = stueck.slice(0, stueck.indexOf("'"));
      if (!spalten.has(tabelle)) continue;
      const bekannt = spalten.get(tabelle);
      const bis = stueck.slice(0, 400);
      for (const m of bis.matchAll(/\.(?:eq|gte|lte|in|order|neq)\('(\w+)'/g)) {
        expect(bekannt.has(m[1]), `${tabelle} hat keine Spalte ${m[1]}`).toBe(true);
        geprueft++;
      }
    }
    expect(geprueft, 'Spaltennamen geprüft').toBeGreaterThan(10);
  });

  test('Die Statusnamen stimmen mit dem Typ in der Datenbank überein', () => {
    const typ = sql.match(/create type public\.bestellstatus as enum\s*\(([^)]*)\)/);
    expect(typ, 'Typ bestellstatus gefunden').not.toBeNull();
    const ausDb = new Set([...typ[1].matchAll(/'(\w+)'/g)].map((m) => m[1]));

    const basis = lies('app/js/data-basis.js');
    const ausApp = basis.match(/export const STATUS = \[([^\]]*)\]/);
    expect(ausApp).not.toBeNull();
    const namen = [...ausApp[1].matchAll(/'(\w+)'/g)].map((m) => m[1]);

    for (const n of namen) {
      expect(ausDb.has(n), `Status ${n} gibt es in der Datenbank nicht`).toBe(true);
    }
    expect(namen.length).toBe(ausDb.size);
  });

  test('Die Sammeldatei passt zu den einzelnen Dateien', () => {
    const alles = lies('supabase/00_alles.sql');
    const marke = '=== ab hier erzeugt ===\n';
    const i = alles.indexOf(marke);
    expect(i, 'Marke in 00_alles.sql gefunden').toBeGreaterThan(0);

    const erwartet = [
      '01_schema', '02_rls', '03_funktionen', '04_storage', '05_push', '06_turnstile'
    ].map((n) => lies(`supabase/${n}.sql`)).join('');

    expect(
      alles.slice(i + marke.length),
      'Sammeldatei ist veraltet. Neu erzeugen: bash supabase/erzeugen.sh'
    ).toBe(erwartet);
  });

  test('Die Grenze für offene Bestellungen ist in App und Datenbank gleich', () => {
    const basis = lies('app/js/data-basis.js');
    const ausApp = Number(basis.match(/MAX_OFFEN = (\d+)/)[1]);
    const ausDb = Number(sql.match(/'neu', 'angenommen', 'bereit'\)\) >= (\d+)/)[1]);
    expect(ausApp).toBe(ausDb);
  });
});
