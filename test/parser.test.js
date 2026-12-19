// Ausführen mit: npm test  (oder: node --test)
// Alle Namen und Adressen in diesen Tests sind erfunden.
const test=require('node:test');
const assert=require('node:assert/strict');
const {parse,hasStreet}=require('../parser.js');

const stopsOf=(...lines)=>parse(['Mo 07.12.2026 Frühdienst',...lines])[0].stops;

test('erkennt Tage mit Datum und Wochentag',()=>{
  const days=parse(['Kopfzeile','Mo 07.12.2026','Di 08.12.2026 Spätdienst']);
  assert.deepEqual(days.map(d=>[d.label,d.iso]),[['Mo 07.12.2026','2026-12-07'],['Di 08.12.2026','2026-12-08']]);
});

test('ignoriert Zeilen vor dem ersten Tag',()=>{
  assert.deepEqual(parse(['Firma Musterweg 1 12345 Berlin']),[]);
});

test('Straßen mit typischer Endung',()=>{
  assert.deepEqual(stopsOf('08:00-09:00 Müller Hauptstraße 12 12345 Berlin'),['Hauptstraße 12, 12345 Berlin']);
  assert.deepEqual(stopsOf('10:00 Meier Berliner Str. 5 a 12345 Berlin-Mitte'),['Berliner Str. 5 a, 12345 Berlin-Mitte']);
  assert.deepEqual(stopsOf('13:00 Kim Hauptstr. 4 79098 Freiburg im Breisgau'),['Hauptstr. 4, 79098 Freiburg im Breisgau']);
});

test('Straße in der Zeile davor',()=>{
  assert.deepEqual(stopsOf('Lindenweg 7','12345 Berlin'),['Lindenweg 7, 12345 Berlin']);
});

test('Komma zwischen Straße und PLZ',()=>{
  assert.deepEqual(stopsOf('09:15-10:00 Schmidt Am Markt 3, 12345 Berlin'),['Am Markt 3, 12345 Berlin']);
  assert.deepEqual(stopsOf('Schmidt Hauptstraße 12, 12345 Berlin'),['Hauptstraße 12, 12345 Berlin']);
});

test('Telefonnummer oder Uhrzeit nach dem Ort',()=>{
  assert.deepEqual(stopsOf('11:00 Kunde Karl-Marx-Allee 90 10243 Berlin 030 1234567'),['Karl-Marx-Allee 90, 10243 Berlin']);
  assert.deepEqual(stopsOf('Kunde Lindenweg 7 12345 Berlin 0171/1234567'),['Lindenweg 7, 12345 Berlin']);
  assert.deepEqual(stopsOf('Kunde Lindenweg 7 12345 Berlin 14:00-15:00'),['Lindenweg 7, 12345 Berlin']);
});

test('mehrteilige Straßennamen',()=>{
  assert.deepEqual(stopsOf('12:00 Schulz Unter den Linden 1 10117 Berlin'),['Unter den Linden 1, 10117 Berlin']);
  assert.deepEqual(stopsOf('Schulz Platz der Republik 3 11011 Berlin'),['Platz der Republik 3, 11011 Berlin']);
  assert.deepEqual(stopsOf('Schulz Im Grund 4 12345 Berlin'),['Im Grund 4, 12345 Berlin']);
});

test('gleiche Adresse direkt hintereinander zählt einmal',()=>{
  assert.deepEqual(stopsOf('A Lindenweg 7 12345 Berlin','B Lindenweg 7 12345 Berlin','C Hauptstraße 1 12345 Berlin'),
    ['Lindenweg 7, 12345 Berlin','Hauptstraße 1, 12345 Berlin']);
});

test('ohne erkennbare Straße bleibt nur PLZ und Ort',()=>{
  const stops=stopsOf('Termin 12345 Berlin');
  assert.deepEqual(stops,['12345 Berlin']);
  assert.equal(hasStreet(stops[0]),false);
  assert.equal(hasStreet('Lindenweg 7, 12345 Berlin'),true);
});
