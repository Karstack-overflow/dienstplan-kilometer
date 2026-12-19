import { describe, expect, test } from 'vitest';
import { businessKm, carCost, DEFAULT_CAR, normalizeCar, perKm } from '../src/lib/carcost';
import { normalizeRates } from '../src/lib/rates';
import { allDays } from '../src/lib/stats';
import type { History } from '../src/lib/types';

const rates = normalizeRates([{ from: '', kmRate: 0.3, mealAllowance: 14 }, { from: '2026-07-01', kmRate: 0.38, mealAllowance: 14 }]);
const day = (iso: string, km: number) => ({ iso, label: iso, km, gt8: false });
const hist: History = {
  '2026-01-05': { label: 'KW 2', total: 100, days: [day('2026-01-05', 100)] },
  '2026-03-30': { label: 'KW 14', total: 100, days: [day('2026-04-01', 100)] },
};
const rows = allDays(hist, { rates, start: 'A', end: 'A' });

describe('Autokosten', () => {
  test('Rechnung wie in der Vorlage', () => {
    const c = carCost(DEFAULT_CAR, 8000, 8000 * 0.3);
    expect(c.km).toBe(20000);
    expect(c.share).toBe(0.4);
    expect(c.items.map((i) => i.amount)).toEqual([1875, 600, 150, 2450, 700]);
    expect(c.fixed).toBe(2625);
    expect(c.variable).toBe(3150);
    expect(c.total).toBe(5775);
    expect(perKm(c, c.total)).toBeCloseTo(0.28875, 10);
    expect(c.businessCost).toBeCloseTo(2310, 6);
    expect(c.refund).toBe(2400);
    expect(c.result).toBeCloseTo(90, 6);
  });

  test('ohne Kilometer und ohne Nutzungsdauer keine Division durch null', () => {
    const c = carCost({ ...DEFAULT_CAR, kmPrivate: 0, years: 0 }, 0, 0);
    expect(c.share).toBe(0);
    expect(c.items[0].amount).toBe(0);
    expect(perKm(c, c.total)).toBe(0);
    expect(c.result).toBe(0);
  });

  test('Restwert über dem Kaufpreis ergibt keine negative Abschreibung', () => {
    expect(carCost({ ...DEFAULT_CAR, residual: 30000 }, 0, 0).items[0].amount).toBe(0);
  });

  test('aus dem Verlauf: Summe der Fahrten und des Kilometergelds', () => {
    const b = businessKm({ ...DEFAULT_CAR, kmSource: 'verlauf' }, rows, '2026', rates);
    expect(b).toEqual({ km: 200, refund: 60, factor: 1, from: '2026-01-05', to: '2026-04-05' });
  });

  test('Hochrechnung über den erfassten Zeitraum aufs ganze Jahr', () => {
    const b = businessKm(DEFAULT_CAR, rows, '2026', rates);
    expect(b.factor).toBeCloseTo(365 / 91, 10);
    expect(b.km).toBeCloseTo(200 * (365 / 91), 6);
    expect(b.refund).toBe(240.66);
  });

  test('Woche über den Jahreswechsel zählt nur ab dem 1. Januar', () => {
    const h: History = { '2025-12-29': { label: 'KW 1', total: 50, days: [day('2026-01-02', 50)] } };
    const b = businessKm(DEFAULT_CAR, allDays(h, { rates, start: 'A', end: 'A' }), '2026', rates);
    expect([b.from, b.to]).toEqual(['2026-01-01', '2026-01-04']);
    expect(b.factor).toBeCloseTo(365 / 4, 10);
  });

  test('eigene Angabe mit dem Satz von heute, für vergangene Jahre vom 31.12.', () => {
    const car = { ...DEFAULT_CAR, kmSource: 'manuell' as const, kmBusiness: 1000 };
    expect(businessKm(car, rows, '2026', rates, new Date('2026-03-01')).refund).toBe(300);
    expect(businessKm(car, rows, '2026', rates, new Date('2027-03-01')).refund).toBe(380);
  });

  test('ohne Verlauf gilt die eigene Angabe', () => {
    expect(businessKm(DEFAULT_CAR, [], '2026', rates, new Date('2026-08-01'))).toMatchObject({ km: 8000, refund: 3040, factor: 1 });
  });

  test('gespeicherte Werte werden geprüft', () => {
    expect(normalizeCar(null)).toEqual(DEFAULT_CAR);
    expect(normalizeCar({ name: 'Golf', price: -5, years: 'x', kmSource: 'egal', fuelPrice: 1.9 }))
      .toEqual({ ...DEFAULT_CAR, name: 'Golf', fuelPrice: 1.9 });
  });
});
