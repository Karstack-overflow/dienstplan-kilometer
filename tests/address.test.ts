import { describe, expect, test } from 'vitest';
import { editEntry, findEntry, mergeBook, normalizeBook, officialSpelling, resolve, respell, sameAddress, withName } from '../src/lib/address';
import { customers } from '../src/lib/parser';
import { checkAddress, type RouteCache } from '../src/lib/routing';
import { mergeWithSaved } from '../src/lib/week';

describe('Adressen angleichen', () => {
  test('gleiche Adresse in anderer Schreibweise', () => {
    const a = 'Berta-Beispiel-Straße 2, 12345 Musterstadt';
    for (const b of ['Berta-Beispiel-Str. 2, 12345 Musterstadt', 'Berta-Beispiel-Strasse 2, 12345 Musterstadt', 'berta beispiel str 2,12345  Musterstadt'])
      expect(sameAddress(a, b)).toBe(true);
    expect(sameAddress('Darmstädterstr. 9, 12345 Ort', 'Darmstädter Straße 9, 12345 Ort')).toBe(true);
  });
  test('andere Hausnummer, PLZ oder Straße bleibt getrennt', () => {
    const a = 'Hauptstr. 2, 12345 Musterstadt';
    for (const b of ['Hauptstraße 12, 12345 Musterstadt', 'Hauptstraße 2a, 12345 Musterstadt', 'Hauptstr. 2, 12346 Musterstadt', 'Hauptweg 2, 12345 Musterstadt'])
      expect(sameAddress(a, b)).toBe(false);
    expect(sameAddress('Hauptstr. 1-3, 12345 Ort', 'Hauptstr. 13, 12345 Ort')).toBe(false);
  });
  test('altes Adressbuch wird übernommen und ohne Dubletten sortiert', () => {
    const book = normalizeBook(['Hauptstr. 2, 12345 Ort', 'Hauptstraße 12, 12345 Ort', 'Hauptstraße 2, 12345 Ort', 7, '']);
    expect(book).toEqual([{ addr: 'Hauptstraße 12, 12345 Ort' }, { addr: 'Hauptstraße 2, 12345 Ort' }]);
    expect(resolve(book, 'Hauptstr. 2, 12345 Ort')).toBe('Hauptstraße 2, 12345 Ort');
    expect(resolve(book, ' Neuweg 1, 12345 Ort ')).toBe('Neuweg 1, 12345 Ort');
    expect(normalizeBook(null)).toEqual([]);
  });
  test('andere Schreibweise gilt nicht als Änderung im Dienstplan', () => {
    const day = { iso: '2026-11-30', label: 'Mo 30.11.2026', gt8: false };
    const saved = { label: '', total: 0, days: [], plan: [{ ...day, stops: ['Hauptstraße 2, 12345 Ort'], orig: ['Hauptstr. 2, 12345 Ort'] }] };
    expect(mergeWithSaved([{ ...day, stops: ['Hauptstraße 2, 12345 Ort'] }], saved)).toEqual([]);
  });
});

describe('Amtliche Schreibweise', () => {
  const osm = { road: 'Beispieler Straße', house_number: '9A', postcode: '12345' };
  test('wird bei gleicher Hausnummer und PLZ übernommen', () => {
    expect(officialSpelling('Beispielerstr. 9a, 12345 Ort', osm)).toBe('Beispieler Straße 9a, 12345 Ort');
  });
  test('sonst nicht', () => {
    expect(officialSpelling('Beispielerstr. 9, 12345 Ort', osm)).toBeNull();
    expect(officialSpelling('Beispielerstr. 9a, 12346 Ort', osm)).toBeNull();
    expect(officialSpelling('Anderer Weg 9a, 12345 Ort', osm)).toBeNull();
    expect(officialSpelling('Beispielerstr. 9a, 12345 Ort', { road: osm.road, postcode: osm.postcode })).toBeNull();
    expect(officialSpelling('12345 Ort', osm)).toBeNull();
  });
  test('Prüfung behält eine gespeicherte Position', async () => {
    const geo = new Map<string, [number, number]>([['Beispielerstr. 9a, 12345 Ort', [1, 2]]]);
    const cache: RouteCache = { getGeo: async (a) => geo.get(a), setGeo: async (a, v) => void geo.set(a, v), getLeg: async () => undefined, setLeg: async () => {} };
    const fetcher = (async () => new Response(JSON.stringify([{ lon: '8', lat: '50', address: osm }]))) as typeof fetch;
    expect(await checkAddress('Beispielerstr. 9a, 12345 Ort', cache, fetcher)).toBe('Beispieler Straße 9a, 12345 Ort');
    expect(geo.get('Beispielerstr. 9a, 12345 Ort')).toEqual([1, 2]);
  });
});

describe('Adressbuch bearbeiten', () => {
  const A = 'Hauptstraße 1, 12345 Ort', B = 'Neuweg 5, 12345 Ort';
  test('Korrektur gilt für neue Pläne, aber nicht für Start und Ende', () => {
    const book = editEntry([{ addr: A, name: 'Alt', auto: true, checked: 'ok' }], A, B, 'Werkstatt');
    expect(book).toMatchObject([{ addr: B, name: 'Werkstatt' }]);
    expect([book[0].checked, book[0].auto]).toEqual([undefined, undefined]);
    expect(resolve(book, 'Hauptstr. 1, 12345 Ort')).toBe(B);
    expect(respell(book, A)).toBe(A);
    expect(withName(book, A, 'x')).toBe('Werkstatt, x');
    // Zurückändern macht aus der alten Adresse wieder einen normalen Eintrag.
    expect(resolve(editEntry(book, B, A, 'Werkstatt'), A)).toBe(A);
  });
  test('Änderung auf eine vorhandene Adresse führt beide zusammen', () => {
    const book = editEntry([{ addr: A }, { addr: B, name: 'Kunde', checked: 'ok' }], A, B, '');
    expect(book).toHaveLength(1);
    expect(book[0]).toMatchObject({ addr: B, name: 'Kunde', checked: 'ok' });
  });
  test('Namen von Hand bleiben, bei mehreren Kunden kein automatischer Name', () => {
    const auto = (name: string) => [{ addr: A, name, auto: true }];
    expect(findEntry(mergeBook([{ addr: A }], auto('A.B. Test')), A)?.name).toBe('A.B. Test');
    expect(findEntry(mergeBook(auto('A.B. Test'), auto('A.B Test')), A)?.name).toBe('A.B. Test');
    expect(findEntry(mergeBook(auto('Eins'), auto('Zwei')), A)?.name).toBe('');
    expect(findEntry(mergeBook(mergeBook(auto('Eins'), auto('Zwei')), auto('Eins')), A)?.name).toBe('');
    expect(findEntry(mergeBook([{ addr: A, name: 'Meiner' }], auto('Zwei')), A)?.name).toBe('Meiner');
  });
  test('Kundennamen aus dem Dienstplan', () => {
    const lines = [
      'Auftrags - ID Name Ankunft Telefon', 'Kunden - ID Straße Dauer PLZ Ort', 'Mo 07.12.2026',
      '1 5790001 Autohaus Muster GmbH & Co. KG 08:00 06142/440411', '55001 Hauptstr. 1 01:00 12345 Ort',
      '0 Pause 12:30', '00:30',
      '2 5790002 Muster Nord 08:00-17:00 Sa. 13:00', '55002-früh Neuweg 5 01:00 12345 Ort',
      '3 5790003 Begutacht.nach §19(2) 15:00', 'Am Markt 3 01:00 12345 Ort',
    ];
    expect(customers(lines)).toEqual([
      { addr: 'Hauptstr. 1, 12345 Ort', name: 'Autohaus Muster GmbH & Co. KG' },
      { addr: 'Neuweg 5, 12345 Ort', name: 'Muster Nord' },
    ]);
  });
});
