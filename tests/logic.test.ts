import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, test } from 'vitest';
import { makeBackup, parseBackup } from '../src/lib/backup';
import { DEFAULT_CAR } from '../src/lib/carcost';
import { toCsv } from '../src/lib/csv';
import { mondayKey } from '../src/lib/format';
import { decodePolyline, driveTime, leg, type RouteCache } from '../src/lib/routing';
import { allDays, byMonth, totals } from '../src/lib/stats';
import { DEFAULT_SETTINGS, normalizeSettings, type History, type Leg } from '../src/lib/types';
import { commutes } from '../src/lib/commute';
import { calculate, combinePlans, mergeWithSaved, onlyWorkplace, planRange } from '../src/lib/week';
import * as db from '../src/lib/db';

const S = { ...DEFAULT_SETTINGS, start: 'Home 1, 12345 Berlin', end: 'Home 1, 12345 Berlin' };

const hist: History = {
  '2026-11-30': {
    label: '30.11.2026 bis 01.12.2026',
    total: 30,
    days: [
      { iso: '2026-11-30', label: 'Mo 30.11.2026', km: 10, gt8: true },
      { iso: '2026-12-01', label: 'Di 01.12.2026', km: 20, gt8: false },
    ],
    plan: [{ iso: '2026-11-30', label: 'Mo 30.11.2026', gt8: true, stops: ['Lindenweg 7, 12345 Berlin'] }],
  },
};

describe('Auswertung', () => {
  test('Kilometergeld und Verpflegung pro Monat', () => {
    const rows = allDays(hist, S);
    expect(rows.map((r) => [r.iso, r.kmMoney, r.meal])).toEqual([['2026-11-30', 3, 14], ['2026-12-01', 6, 0]]);
    expect(rows[0].route).toEqual([S.start, 'Lindenweg 7, 12345 Berlin', S.end]);
    const m = byMonth(rows);
    expect(Object.keys(m)).toEqual(['2026-11', '2026-12']);
    expect(totals(rows)).toEqual({ km: 30, days: 2, long: 1, kmMoney: 9, meal: 14, sum: 23 });
  });
  test('Montag als Wochenschlüssel', () => {
    expect(mondayKey('2026-12-06')).toBe('2026-11-30');
    expect(mondayKey('2026-11-30')).toBe('2026-11-30');
  });
});

describe('CSV', () => {
  test('Semikolon, Dezimalkomma, BOM, Anführungszeichen', () => {
    const csv = toCsv(allDays(hist, S));
    expect(csv.startsWith('\ufeffDatum;Wochentag;Kilometer')).toBe(true);
    const lines = csv.trim().split('\r\n');
    expect(lines[1]).toBe('30.11.2026;Mo;10,00;ja;3,00;14,00;17,00;"Home 1, 12345 Berlin → Lindenweg 7, 12345 Berlin → Home 1, 12345 Berlin"'.replace(/"/g, ''));
    expect(lines[2]).toBe('01.12.2026;Di;20,00;nein;6,00;0,00;6,00;');
  });
});

describe('Sicherung', () => {
  test('Version 1 der alten App wird gelesen', () => {
    const b = parseBackup(JSON.stringify({ app: 'dienstplan-kilometer', version: 1, start: 'A', end: 'B', book: ['X', 3], hist, geo: { X: [1, 2] }, leg: { 'A > B': 5 } }));
    expect(b.settings).toEqual({ ...DEFAULT_SETTINGS, start: 'A', end: 'B', roundTrip: false });
    // Einzelner Satz im alten Format wird zu einem Zeitraum.
    const old = parseBackup(JSON.stringify({ app: 'dienstplan-kilometer', hist: {}, settings: { start: '', end: '', kmRate: 0.38, mealAllowance: 15 } }));
    expect(old.settings.rates).toEqual([{ from: '', kmRate: 0.38, mealAllowance: 15 }]);
    expect(b.book).toEqual([{ addr: 'X' }]);
    expect(b.leg).toEqual({ 'A > B': { km: 5 } });
    expect(Object.keys(b.hist)).toEqual(['2026-11-30']);
    expect([b.hist['2026-11-30'].start, b.hist['2026-11-30'].end]).toEqual(['A', 'B']);
  });
  test('aktuelle Version hin und zurück', () => {
    const h = { '2026-11-30': { ...hist['2026-11-30'], start: 'X', end: 'Y' } };
    const b = makeBackup({ settings: { ...S, rates: [{ from: '', kmRate: 0.3, mealAllowance: 14 }, { from: '2026-07-01', kmRate: 0.38, mealAllowance: 14 }] }, book: [], hist: h, geo: {}, leg: { k: { km: 1, line: 'abc' } } });
    expect(parseBackup(JSON.stringify(b))).toEqual(b);
  });
  test('Autokosten in der Sicherung', () => {
    const car = { ...DEFAULT_CAR, name: 'Golf', kmSource: 'manuell' as const, kmBusiness: 9000 };
    const b = makeBackup({ settings: S, book: [], hist: {}, geo: {}, leg: {}, car });
    expect(parseBackup(JSON.stringify(b)).car).toEqual(car);
    expect(parseBackup(JSON.stringify({ ...b, car: undefined })).car).toBeUndefined();
    expect(parseBackup(JSON.stringify({ ...b, car: { price: 'viel' } })).car).toEqual(DEFAULT_CAR);
  });
  test('ungültige Dateien und Wochen', () => {
    expect(() => parseBackup('kein json')).toThrow(/keine gültige/);
    expect(() => parseBackup('{"app":"andere"}')).toThrow(/keine Sicherung/);
    const b = parseBackup(JSON.stringify({ app: 'dienstplan-kilometer', hist: { '2026-01-05': { label: 'x' }, kaputt: hist['2026-11-30'] } }));
    expect(b.hist).toEqual({});
  });
});

describe('Routing', () => {
  test('Polyline wird entschlüsselt', () => {
    expect(decodePolyline('_p~iF~ps|U_ulLnnqC_mqNvxq`@')).toEqual([[38.5, -120.2], [40.7, -120.95], [43.252, -126.453]]);
  });
  test('Fahrzeit wird für alte Einträge nachgeladen, Kilometer bleiben', async () => {
    const legs = new Map<string, Leg>([['A > B', { km: 11, line: 'alt' }]]);
    const cache: RouteCache = { getGeo: async () => [8, 50], setGeo: async () => {}, getLeg: async (k) => legs.get(k), setLeg: async (k, v) => void legs.set(k, v) };
    const fetcher = (async () => new Response(JSON.stringify({ routes: [{ distance: 12345, duration: 1510, geometry: 'abc' }] }))) as typeof fetch;
    expect(await driveTime('A', 'B', cache, fetcher)).toBe(25);
    expect(legs.get('A > B')).toEqual({ km: 11, min: 25, line: 'abc' });
    expect(await driveTime('A', 'A', cache, fetcher)).toBe(0);
  });
  test('Strecke aus dem Netz, danach aus dem Cache', async () => {
    const legs = new Map<string, Leg>();
    const geo = new Map<string, [number, number]>([['A', [13, 52]], ['B', [13.1, 52.1]]]);
    const cache: RouteCache = {
      getGeo: async (a) => geo.get(a), setGeo: async (a, v) => void geo.set(a, v),
      getLeg: async (k) => legs.get(k), setLeg: async (k, v) => void legs.set(k, v),
    };
    let calls = 0;
    const fetcher = (async () => { calls++; return new Response(JSON.stringify({ routes: [{ distance: 12345, geometry: 'abc' }] })); }) as typeof fetch;
    expect(await leg('A', 'B', cache, true, fetcher)).toEqual({ km: 12.345, line: 'abc' });
    expect(await leg('A', 'B', cache, true, fetcher)).toEqual({ km: 12.345, line: 'abc' });
    expect(calls).toBe(1);
    // Alte Einträge ohne Linie: Linie wird nachgeladen, Kilometer bleiben.
    legs.set('A > B', { km: 11 });
    expect(await leg('A', 'B', cache, true, fetcher)).toEqual({ km: 11, line: 'abc' });
    const bad = (async () => new Response('', { status: 429 })) as typeof fetch;
    legs.clear();
    await expect(leg('A', 'B', cache, false, bad)).rejects.toThrow(/429/);
  });
});

describe('Woche', () => {
  test('Abgleich mit gespeicherter Woche', () => {
    const saved = { ...hist['2026-11-30'], plan: [{ iso: '2026-11-30', label: 'Mo 30.11.2026', gt8: true, stops: ['Korrigiert 1, 12345 Berlin'], orig: ['12345 Berlin'] }] };
    const same = [{ iso: '2026-11-30', label: 'Mo 30.11.2026', gt8: false, stops: ['12345 Berlin'] }];
    expect(mergeWithSaved(same, saved)).toEqual([]);
    expect(same[0].stops).toEqual(['Korrigiert 1, 12345 Berlin']);
    expect(same[0].gt8).toBe(true);
    const changed = [{ iso: '2026-11-30', label: 'Mo 30.11.2026', gt8: false, stops: ['A', 'B'] }, { iso: '2026-12-01', label: 'Di 01.12.2026', gt8: false, stops: ['C'] }];
    expect(mergeWithSaved(changed, saved)).toEqual(['Mo 30.11.2026: geändert (1 → 2 Einsatzorte)', 'Di 01.12.2026: neu']);
    expect(mergeWithSaved(same, undefined)).toBeNull();
  });
  test('Plan für einen Teil der Woche lässt die anderen Tage stehen', () => {
    expect(planRange('TourPlan-1234-Muster-20261207-20261212.pdf')).toEqual(['2026-12-07', '2026-12-12']);
    expect(planRange('TourPlan-1234-Muster-20261208.pdf')).toEqual(['2026-12-08', '2026-12-08']);
    expect(planRange('Dienstplan.1234.20260102131915.pdf')).toBeNull();
    const day = (iso: string, stop: string, gt8 = false) => ({ iso, label: iso, gt8, stops: [stop], orig: [stop] });
    const saved = { label: '', total: 0, days: [], plan: [day('2026-12-07', 'A'), day('2026-12-08', 'B'), day('2026-12-09', 'C')] };
    const part = [day('2026-12-08', 'X')];
    expect(mergeWithSaved(part, saved, [['2026-12-08', '2026-12-08']])).toEqual(['2026-12-08: Adressen geändert']);
    expect(part.map((d) => d.stops[0])).toEqual(['A', 'X', 'C']);
    const full = [day('2026-12-08', 'B')];
    expect(mergeWithSaved(full, saved, [['2026-12-07', '2026-12-12']])).toEqual(['2026-12-07: entfällt', '2026-12-09: entfällt']);
  });
  test('Neue Dienstzeit ersetzt den Vorschlag, aber keinen Haken von Hand', () => {
    const shift = (minutes: number) => ({ start: '08:00', end: '', minutes });
    const day = (gt8: boolean, minutes: number) => ({ iso: '2026-12-07', label: 'Mo', gt8, stops: ['A'], orig: ['A'], shift: shift(minutes) });
    const merge = (old: ReturnType<typeof day>) => {
      const next = [day(true, 540)];
      return [mergeWithSaved(next, { plan: [old] }), next[0].gt8];
    };
    expect(merge(day(false, 450))).toEqual([['Mo: jetzt über 8 Std'], true]);
    expect(merge(day(false, 500))).toEqual([[], false]);
  });
  test('Mehrere Pläne für eine Woche: der zuletzt gedruckte gilt', () => {
    const day = (iso: string, stop: string) => ({ iso, label: iso, gt8: false, stops: [stop], orig: [stop] });
    const older = { days: [day('2026-12-07', 'A'), day('2026-12-08', 'B')], printed: '2026-12-01 08:00', range: planRange('P-20261207-20261212.pdf') };
    const newer = { days: [day('2026-12-08', 'X')], printed: '2026-12-07 15:00', range: planRange('P-20261208.pdf') };
    const r = combinePlans([newer, older]);
    expect(r.days.map((d) => d.stops[0])).toEqual(['A', 'X']);
    expect(older.days[1].stops).toEqual(['B']);
    // Gespeicherte Korrekturen bleiben, auch wenn der ältere Plan noch einmal dabei ist.
    const saved = { plan: [{ ...day('2026-12-08', 'X'), stops: ['X korrigiert'] }, day('2026-12-07', 'A')] };
    expect(mergeWithSaved(r.days, saved, r.ranges)).toEqual([]);
    expect(r.days[1].stops).toEqual(['X korrigiert']);
    expect(combinePlans([older, { ...newer, range: null }]).ranges).toEqual([]);
  });
  test('Fahrzeit zählt zur Abwesenheit, der Arbeitsweg nicht', async () => {
    const H = 'Wohnweg 1, 12345 Ort', W = 'Werkstraße 2, 12345 Ort', K = 'Kundenweg 3, 12345 Ort';
    const cache: RouteCache = { getGeo: async () => undefined, setGeo: async () => {}, getLeg: async () => ({ km: 10, min: 20, line: '' }), setLeg: async () => {} };
    const day = (minutes: number, gt8: boolean, stops: string[], away?: number) =>
      ({ iso: '2026-12-07', label: 'Mo 07.12.2026', gt8, stops, shift: { start: '08:00', end: '', minutes }, ...(away ? { away } : {}) });
    const run = async (d: ReturnType<typeof day>, meal = false, c = cache) => {
      const p = (await calculate([d], H, H, c, undefined, [{ addr: W, meal }])).week.plan![0];
      return [p.away, p.gt8];
    };
    expect(await run(day(480, false, [K]))).toEqual([520, true]);
    expect(await run(day(430, false, [K]))).toEqual([470, false]);
    expect(await run(day(480, false, [W, K]))).toEqual([500, true]);
    expect(await run(day(480, false, [W]))).toEqual([480, false]);
    expect(await run(day(480, false, [W], undefined), true)).toEqual([520, true]);
    // Von Hand geändert: bleibt.
    expect(await run(day(480, false, [K], 520))).toEqual([520, false]);
    expect(await run(day(420, true, [K]))).toEqual([460, true]);
    // Fahrzeit nicht abrufbar: Vorschlag aus der Dienstzeit.
    const old = { ...cache, getLeg: async () => ({ km: 10, line: '' }), getGeo: async () => { throw new Error('offline'); } };
    expect(await run(day(480, false, [K]), false, old)).toEqual([undefined, false]);
  });
  test('Arbeitsweg zählt in beide Richtungen 0 km', async () => {
    const asked: string[] = [];
    const cache: RouteCache = { getGeo: async () => undefined, setGeo: async () => {}, getLeg: async (k) => (asked.push(k), { km: 10, line: '' }), setLeg: async () => {} };
    const H = 'Wohnweg 1, 12345 Ort', W = 'Werkstraße 2, 12345 Ort', K = 'Kundenweg 3, 12345 Ort';
    const day = (iso: string, ...stops: string[]) => ({ iso, label: 'Mo ' + iso, gt8: false, stops });
    const run = async (...stops: string[]) => (await calculate([day('2026-12-07', ...stops)], H, H, cache, undefined, [{ addr: 'Werkstr. 2, 12345 Ort', meal: false }])).week;
    expect((await run(W)).total).toBe(0);
    expect(asked).toHaveLength(2);
    expect((await run(W, K)).rows!.filter((r) => r.t === 'leg').map((r) => [r.km, !!r.commute])).toEqual([[0, true], [10, false], [10, false]]);
    expect((await run(K, W)).total).toBe(20);
    expect((await run(K)).total).toBe(20);
  });
  test('nur Dienstsitz: keine Verpflegung', async () => {
    const cache: RouteCache = { getGeo: async () => undefined, setGeo: async () => {}, getLeg: async () => ({ km: 10, line: '' }), setLeg: async () => {} };
    const H = 'Wohnweg 1, 12345 Ort', W = 'Werkstraße 2, 12345 Ort', K = 'Kundenweg 3, 12345 Ort';
    const day = (iso: string, stops: string[], gt8 = true) => ({ iso, label: 'Mo ' + iso, gt8, stops });
    const { key, week } = await calculate([day('2026-12-07', [W]), day('2026-12-08', [W, K]), day('2026-12-09', [W], false)], H, H, cache, undefined, [{ addr: 'Werkstr. 2, 12345 Ort', meal: false }]);
    expect(week.days.map((d) => [d.gt8, !!d.noMeal])).toEqual([[true, true], [true, false], [false, false]]);
    const rows = allDays({ [key]: week }, S);
    expect(rows.map((r) => r.meal)).toEqual([0, 14, 0]);
    expect(totals(rows).long).toBe(1);
  });
  test('Verpflegung je Standort', () => {
    const sites = [{ addr: 'A-Weg 1, 12345 Ort', meal: false }, { addr: 'B-Weg 2, 12345 Ort', meal: true }];
    expect(onlyWorkplace(['A-Weg 1, 12345 Ort'], sites)).toBe(true);
    expect(onlyWorkplace(['B-Weg 2, 12345 Ort'], sites)).toBe(false);
    expect(onlyWorkplace(['A-Weg 1, 12345 Ort', 'B-Weg 2, 12345 Ort'], sites)).toBe(false);
  });
  test('Hinfahrten zum Dienstsitz für die Steuer', async () => {
    let online = true;
    const cache: RouteCache = { getGeo: async () => undefined, setGeo: async () => {}, getLeg: async (k) => { if (!online) throw new Error('offline'); return { km: k.includes('Werkstraße') ? 12 : 7, line: '' }; }, setLeg: async () => {} };
    const H = 'Wohnweg 1, 12345 Ort', W = 'Werkstraße 2, 12345 Ort', X = 'Zweigweg 4, 12345 Ort', K = 'Kundenweg 3, 12345 Ort';
    const sites = [{ addr: W, meal: false }, { addr: X, meal: false }];
    const day = (iso: string, ...stops: string[]) => ({ iso, label: 'Mo ' + iso, gt8: false, stops });
    const a = await calculate([day('2026-12-07', W), day('2026-12-08', W, K), day('2026-12-09', K, W), day('2026-12-10', X), day('2026-12-11', W, X)], H, H, cache, undefined, sites);
    expect(a.week.days.map((d) => d.km)).toEqual([0, 19, 19, 0, 12]);
    const hist: History = { [a.key]: a.week };
    expect(commutes(hist, '2026', sites)).toEqual({ stale: [], groups: [
      { from: H, to: W, km: 12, dates: ['2026-12-07', '2026-12-08', '2026-12-11'] },
      { from: H, to: X, km: 7, dates: ['2026-12-10'] },
    ] });
    expect(commutes(hist, '2025', sites).groups).toEqual([]);
    // Ohne Dienstsitz berechnet, später eingetragen, im Plan mit anderer PLZ: Hinweis statt stiller Lücke.
    const b = await calculate([day('2026-11-02', 'Werkstr. 2, 12399 Ort')], H, H, cache);
    expect(commutes({ x: b.week }, '2026', sites)).toEqual({ groups: [], stale: [b.week.label] });
    // Ohne Verbindung wird die Woche trotzdem berechnet.
    online = false;
    const c = await calculate([day('2026-11-09', W)], H, H, cache, undefined, sites);
    expect(c.week.total).toBe(0);
    expect(commutes({ x: c.week }, '2026', sites).stale).toHaveLength(1);
  });
  test('ein einzelner Dienstsitz aus älteren Einstellungen wird übernommen', () => {
    expect(normalizeSettings({ workplace: 'W 1' } as never, []).workplaces).toEqual([{ addr: 'W 1', meal: false }]);
    expect(normalizeSettings({ workplaces: [{ addr: 'A 1', meal: true }, { addr: ' ' }, 3] } as never, []).workplaces).toEqual([{ addr: 'A 1', meal: true }]);
  });
  test('Berechnung mit Cache', async () => {
    const legs = new Map<string, Leg>([['H > A', { km: 5, line: '' }], ['A > H', { km: 6, line: '' }]]);
    const cache: RouteCache = { getGeo: async () => undefined, setGeo: async () => {}, getLeg: async (k) => legs.get(k), setLeg: async () => {} };
    const { key, week } = await calculate(
      [{ iso: '2026-12-02', label: 'Mi 02.12.2026', gt8: true, stops: ['A', 'A', ' '] }, { iso: '2026-12-03', label: 'Do 03.12.2026', gt8: false, stops: [] }],
      'H', 'H', cache,
    );
    expect(key).toBe('2026-11-30');
    expect(week.total).toBe(11);
    expect(week.days).toEqual([{ iso: '2026-12-02', label: 'Mi 02.12.2026', km: 11, gt8: true }]);
    expect(week.plan?.[0].stops).toEqual(['A', 'A']);
  });
});

describe('Speicher', () => {
  beforeEach(async () => {
    await db._reset();
    indexedDB.deleteDatabase('dienstplan-kilometer');
  });
  test('Daten der alten Version werden aus localStorage übernommen', async () => {
    const data: Record<string, string> = {
      start: JSON.stringify('Home 1'), end: JSON.stringify('Home 2'), book: JSON.stringify(['X']),
      hist: JSON.stringify(hist), geo: JSON.stringify({ X: [1, 2] }), leg: JSON.stringify({ 'A > B': 7 }),
    };
    const ls = { getItem: (k: string) => data[k] ?? null } as Storage;
    await db.migrateFromLocalStorage(ls);
    const all = await db.loadAll();
    expect(all.settings).toEqual({ ...DEFAULT_SETTINGS, start: 'Home 1', end: 'Home 2', roundTrip: false });
    expect(all.book).toEqual([{ addr: 'X' }]);
    // Alte Wochen bekommen einmalig die damaligen Adressen, damit ein späterer Umzug sie nicht ändert.
    expect(all.weeks).toEqual({ '2026-11-30': { ...hist['2026-11-30'], start: 'Home 1', end: 'Home 2' } });
    await db.kvSet('settings', { ...DEFAULT_SETTINGS, start: 'Neu 5', end: 'Neu 5' });
    expect((await db.loadAll()).weeks['2026-11-30'].start).toBe('Home 1');
    expect(await db.loadLegs()).toEqual({ 'A > B': { km: 7 } });
    // Zweiter Start: keine erneute Übernahme.
    data.hist = JSON.stringify({});
    await db.saveWeek('2026-12-07', { ...hist['2026-11-30'], label: 'neu' });
    await db.migrateFromLocalStorage(ls);
    expect(Object.keys((await db.loadAll()).weeks)).toEqual(['2026-11-30', '2026-12-07']);
  });
});

describe('Wohnadresse und „Ende = Start“', () => {
  const rates = DEFAULT_SETTINGS.rates;
  test('gleiche oder fehlende Endadresse heißt hin und zurück', () => {
    expect(normalizeSettings({ start: 'Wohnweg 1', end: 'Wohnweg 1' }, rates)).toMatchObject({ roundTrip: true, end: 'Wohnweg 1' });
    expect(normalizeSettings({ start: 'Wohnweg 1', end: '' }, rates)).toMatchObject({ roundTrip: true, end: 'Wohnweg 1' });
    expect(normalizeSettings({ start: 'Wohnweg 1', end: 'Büro 2' }, rates)).toMatchObject({ roundTrip: false, end: 'Büro 2' });
  });
  test('gespeicherter Schalter gewinnt, bei „an“ folgt das Ende dem Start', () => {
    expect(normalizeSettings({ start: 'Wohnweg 1', end: 'Büro 2', roundTrip: true }, rates)).toMatchObject({ roundTrip: true, end: 'Wohnweg 1' });
    expect(normalizeSettings({ start: 'Wohnweg 1', end: 'Wohnweg 1', roundTrip: false }, rates)).toMatchObject({ roundTrip: false, end: 'Wohnweg 1' });
  });
});
