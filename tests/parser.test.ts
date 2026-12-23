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

// Aufbau wie ein echter Tourenplan: Ankunft in der ersten Zeile, Dauer in der Adresszeile,
// Pausen mit Dauer in einer eigenen Zeile. Alle Daten erfunden.
describe('Tourenplan mit Spalte „Dauer“', () => {
  const plan = [
    'Dienstplan 50.Wo. für Erika Muster (12345) 01.12.2026 10:00',
    'Tag',
    'Auftrags - ID Name Ankunft Telefon',
    'Kunden - ID Straße Dauer PLZ Ort',
    'Mo 07.12.2026',
    '1 11111111 Firma Beispiel 08:00 01234/111111',
    '22222 Musterstr. 15 08:05 12345 Musterstadt',
    '0 Pause 12:30',
    '00:30',
    'Di 08.12.2026',
    '1 3333333 Muster GmbH 08:00 01234/22222',
    '44444 Gartenstraße 16 00:50 23456 Beispielhausen',
    '0 Pause 12:30',
    '00:30',
    '2 3333334 Werkstatt Beispiel 15:00 01234/33333',
    '44445- Ringstraße 2 01:00 23456 Beispielhausen',
    'Nachmittag SA nur bis 13 Uhr',
    'Do 10.12.2026',
    '1 11111112 Schulungszentrum 08:00 01234/44444',
    '55555 Nord-Süd 08:30 34567 Neudorf',
    'Lerchenwiese 2',
    '0 Pause 12:30',
    '00:30',
    'Sa 12.12.2026',
    '1 6666666 Verein Beispiel 08:00-14:00 Sa. 08:00',
    '77777 SA Sa. Neustädter Str. 119 06:00 45678 Altstadt',
  ];
  const days = parse(plan);

  test('Dauer und Pausendauer sind keine Uhrzeiten', () => {
    expect(days.map((d) => d.shift)).toEqual([
      { start: '08:00', end: '16:05', minutes: 485 },
      { start: '08:00', end: '16:00', minutes: 480 },
      { start: '08:00', end: '16:30', minutes: 510 },
      { start: '08:00', end: '14:00', minutes: 360 },
    ]);
    expect(days.map((d) => d.gt8)).toEqual([true, false, true, false]);
  });
  test('Kundennummer vor der Straße und Straße in der Zeile danach', () => {
    expect(days.map((d) => d.stops)).toEqual([
      ['Musterstr. 15, 12345 Musterstadt'],
      ['Gartenstraße 16, 23456 Beispielhausen', 'Ringstraße 2, 23456 Beispielhausen'],
      ['Lerchenwiese 2, 34567 Neudorf'],
      ['Neustädter Str. 119, 45678 Altstadt'],
    ]);
  });
  test('Uhrzeit vor der Straße und Zusatz im Straßennamen', () => {
    const [d] = parse([
      ...plan.slice(0, 5),
      '1 1111111 Kurs Beispiel 08:00', '22222 Mo 08:00 Musterstr. 15 00:50 12345 Musterstadt',
      '2 1111112 Firma Beispiel 08:50 01234/111111 privat', '22223 Musterstraße (L123) 15 03:40 12345 Musterstadt (Tal)',
    ]);
    expect(d.shift).toEqual({ start: '08:00', end: '12:30', minutes: 270 });
    expect(d.stops).toEqual(['Musterstr. 15, 12345 Musterstadt', 'Musterstraße 15, 12345 Musterstadt (Tal)']);
  });
  test('ohne Spalte „Dauer“ bleiben Zeiten Uhrzeiten', () => {
    expect(shiftFrom(['08:00 A', '44444 Gartenstraße 16 09:30 23456 Beispielhausen'])).toEqual({ start: '08:00', end: '09:30', minutes: 90 });
  });
  test('Straße in der nächsten Zeile gehört nicht zur folgenden PLZ-Zeile', () => {
    expect(stopsOf('Termin 12345 Berlin', 'Lindenweg 7', '12345 Berlin')).toEqual(['12345 Berlin', 'Lindenweg 7, 12345 Berlin']);
  });
});
