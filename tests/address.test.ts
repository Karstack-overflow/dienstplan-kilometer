import { describe, expect, test } from 'vitest';
import { dedupeAddresses, matcher, sameAddress } from '../src/lib/address';
import { mergeWithSaved } from '../src/lib/week';

describe('Adressen angleichen', () => {
  test('gleiche Adresse in anderer Schreibweise', () => {
    const a = 'Berta-Beispiel-Straße 2, 12345 Musterstadt';
    for (const b of ['Berta-Beispiel-Str. 2, 12345 Musterstadt', 'Berta-Beispiel-Strasse 2, 12345 Musterstadt', 'berta beispiel str 2,12345  Musterstadt'])
      expect(sameAddress(a, b)).toBe(true);
    expect(sameAddress('Musterstädterstr. 9, 12345 Ort', 'Musterstädter Straße 9, 12345 Ort')).toBe(true);
  });
  test('andere Hausnummer, PLZ oder Straße bleibt getrennt', () => {
    const a = 'Hauptstr. 2, 12345 Musterstadt';
    for (const b of ['Hauptstraße 12, 12345 Musterstadt', 'Hauptstraße 2a, 12345 Musterstadt', 'Hauptstr. 2, 12346 Musterstadt', 'Hauptweg 2, 12345 Musterstadt'])
      expect(sameAddress(a, b)).toBe(false);
    expect(sameAddress('Hauptstr. 1-3, 12345 Ort', 'Hauptstr. 13, 12345 Ort')).toBe(false);
  });
  test('Adressbuch behält die ausführliche Schreibweise', () => {
    const book = dedupeAddresses(['Hauptstr. 2, 12345 Ort', 'Hauptstraße 12, 12345 Ort', 'Hauptstraße 2, 12345 Ort']);
    expect(book).toEqual(['Hauptstraße 12, 12345 Ort', 'Hauptstraße 2, 12345 Ort']);
    expect(matcher(book)('Hauptstr. 2, 12345 Ort')).toBe('Hauptstraße 2, 12345 Ort');
    expect(matcher(book)(' Neuweg 1, 12345 Ort ')).toBe('Neuweg 1, 12345 Ort');
  });
  test('andere Schreibweise gilt nicht als Änderung im Dienstplan', () => {
    const day = { iso: '2026-11-30', label: 'Mo 30.11.2026', gt8: false };
    const saved = { label: '', total: 0, days: [], plan: [{ ...day, stops: ['Hauptstraße 2, 12345 Ort'], orig: ['Hauptstr. 2, 12345 Ort'] }] };
    expect(mergeWithSaved([{ ...day, stops: ['Hauptstraße 2, 12345 Ort'] }], saved)).toEqual([]);
  });
});
