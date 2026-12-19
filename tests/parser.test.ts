// Alle Namen und Adressen in diesen Tests sind erfunden.
import { describe, expect, test } from 'vitest';
import { hasStreet, parse, shiftFrom } from '../src/lib/parser';

const stopsOf = (...lines: string[]) => parse(['Mo 07.12.2026 Frühdienst', ...lines])[0].stops;

describe('Tage', () => {
  test('Datum mit Wochentag', () => {
    const days = parse(['Kopfzeile', 'Mo 07.12.2026', 'Di 08.12.2026 Spätdienst']);
    expect(days.map((d) => [d.label, d.iso])).toEqual([['Mo 07.12.2026', '2026-12-07'], ['Di 08.12.2026', '2026-12-08']]);
  });
  test('ausgeschriebener Wochentag und zweistellige Jahreszahl', () => {
    const days = parse(['Montag, 07.12.2026', 'Di. 08.12.26']);
    expect(days.map((d) => d.label)).toEqual(['Mo 07.12.2026', 'Di 08.12.2026']);
  });
  test('gleicher Tag zweimal wird zusammengeführt', () => {
    const days = parse(['Mo 07.12.2026', 'A Lindenweg 7 12345 Berlin', 'Mo 07.12.2026', 'B Hauptstraße 1 12345 Berlin']);
    expect(days).toHaveLength(1);
    expect(days[0].stops).toEqual(['Lindenweg 7, 12345 Berlin', 'Hauptstraße 1, 12345 Berlin']);
  });
  test('ignoriert Zeilen vor dem ersten Tag', () => {
    expect(parse(['Firma Musterweg 1 12345 Berlin'])).toEqual([]);
  });
});

describe('Adressen', () => {
  test('Straßen mit typischer Endung', () => {
    expect(stopsOf('08:00-09:00 Müller Hauptstraße 12 12345 Berlin')).toEqual(['Hauptstraße 12, 12345 Berlin']);
    expect(stopsOf('10:00 Meier Berliner Str. 5 a 12345 Berlin-Mitte')).toEqual(['Berliner Str. 5 a, 12345 Berlin-Mitte']);
    expect(stopsOf('13:00 Kim Hauptstr. 4 79098 Freiburg im Breisgau')).toEqual(['Hauptstr. 4, 79098 Freiburg im Breisgau']);
  });
  test('Straße in der Zeile davor', () => {
    expect(stopsOf('Lindenweg 7', '12345 Berlin')).toEqual(['Lindenweg 7, 12345 Berlin']);
  });
  test('Komma zwischen Straße und PLZ', () => {
    expect(stopsOf('09:15-10:00 Schmidt Am Markt 3, 12345 Berlin')).toEqual(['Am Markt 3, 12345 Berlin']);
  });
  test('Telefonnummer oder Uhrzeit nach dem Ort', () => {
    expect(stopsOf('11:00 Kunde Karl-Marx-Allee 90 10243 Berlin 030 1234567')).toEqual(['Karl-Marx-Allee 90, 10243 Berlin']);
    expect(stopsOf('Kunde Lindenweg 7 12345 Berlin 0171/1234567')).toEqual(['Lindenweg 7, 12345 Berlin']);
    expect(stopsOf('Kunde Lindenweg 7 12345 Berlin 14:00-15:00')).toEqual(['Lindenweg 7, 12345 Berlin']);
  });
  test('mehrteilige Straßennamen', () => {
    expect(stopsOf('12:00 Schulz Unter den Linden 1 10117 Berlin')).toEqual(['Unter den Linden 1, 10117 Berlin']);
    expect(stopsOf('Schulz Platz der Republik 3 11011 Berlin')).toEqual(['Platz der Republik 3, 11011 Berlin']);
    expect(stopsOf('Schulz Im Grund 4 12345 Berlin')).toEqual(['Im Grund 4, 12345 Berlin']);
  });
  test('gleiche Adresse direkt hintereinander zählt einmal', () => {
    expect(stopsOf('A Lindenweg 7 12345 Berlin', 'B Lindenweg 7 12345 Berlin', 'C Hauptstraße 1 12345 Berlin')).toEqual([
      'Lindenweg 7, 12345 Berlin',
      'Hauptstraße 1, 12345 Berlin',
    ]);
  });
  test('ohne Straße bleibt nur PLZ und Ort', () => {
    const stops = stopsOf('Termin 12345 Berlin');
    expect(stops).toEqual(['12345 Berlin']);
    expect(hasStreet(stops[0])).toBe(false);
    expect(hasStreet('Lindenweg 7, 12345 Berlin')).toBe(true);
  });
});

describe('Dienstzeit und > 8 Std', () => {
  test('frühester Beginn bis spätestes Ende', () => {
    expect(shiftFrom(['06:00-07:00 A', '08:00 B', '14:30-15:30 C'])).toEqual({ start: '06:00', end: '15:30', minutes: 570 });
  });
  test('Dienst über Mitternacht', () => {
    expect(shiftFrom(['22:00-23:00', '05:00-06:00'])).toEqual({ start: '22:00', end: '06:00', minutes: 480 });
    expect(shiftFrom(['21:30-06:00'])).toEqual({ start: '21:30', end: '06:00', minutes: 510 });
  });
  test('Schichtzeit in der Tageszeile und Termine darunter', () => {
    expect(shiftFrom([' Frühdienst 06:00-15:00', '06:15-07:00 A', '08:00 B', '14:00 C'])).toEqual({ start: '06:00', end: '15:00', minutes: 540 });
  });
  test('Reihenfolge egal, „bis“ und Gedankenstrich', () => {
    expect(shiftFrom(['12:00 bis 13:00', '08:00 – 09:00'])).toEqual({ start: '08:00', end: '13:00', minutes: 300 });
  });
  test('eine einzelne Uhrzeit reicht nicht', () => {
    expect(shiftFrom(['08:00 Termin'])).toBeNull();
  });
  test('Datumsangaben sind keine Uhrzeiten', () => {
    expect(shiftFrom(['Stand 07.12.2026', 'Tel 030 1234567'])).toBeNull();
  });
  test('Tag über 8 Stunden wird vorgeschlagen', () => {
    const [long, short] = parse([
      'Mo 07.12.2026 06:00-15:00', 'A Lindenweg 7 12345 Berlin',
      'Di 08.12.2026', '08:00-09:00 A Lindenweg 7 12345 Berlin', '12:00-13:00 B Hauptstraße 1 12345 Berlin',
    ]);
    expect(long.gt8).toBe(true);
    expect(long.shift?.minutes).toBe(540);
    expect(short.gt8).toBe(false);
    expect(short.shift).toEqual({ start: '08:00', end: '13:00', minutes: 300 });
  });
  test('genau 8 Stunden zählen nicht', () => {
    expect(parse(['Mo 07.12.2026 06:00-14:00'])[0].gt8).toBe(false);
  });
});
