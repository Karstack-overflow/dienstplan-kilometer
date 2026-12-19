import { describe, expect, test } from 'vitest';
import { normalizeRates, periodsFor, rateFor, ratesFromSettings, until } from '../src/lib/rates';
import { allDays, totals } from '../src/lib/stats';
import type { History } from '../src/lib/types';

const rates = normalizeRates([
  { from: '2026-07-01', kmRate: 0.38, mealAllowance: 14 },
  { from: '', kmRate: 0.3, mealAllowance: 14 },
  { from: '2027-01-01', kmRate: 0.38, mealAllowance: 16 },
]);

describe('Pauschalen mit Zeitraum', () => {
  test('werden sortiert, der erste gilt von Anfang an', () => {
    expect(rates.map((r) => r.from)).toEqual(['', '2026-07-01', '2027-01-01']);
    expect(normalizeRates([{ from: '2026-03-01', kmRate: 0.3, mealAllowance: 14 }])[0].from).toBe('');
    expect(normalizeRates([])).toEqual([{ from: '', kmRate: 0.3, mealAllowance: 14 }]);
  });
  test('gleiches Datum zweimal: der spätere Eintrag gewinnt', () => {
    expect(normalizeRates([{ from: '', kmRate: 0.3, mealAllowance: 14 }, { from: '2026-07-01', kmRate: 0.35, mealAllowance: 14 }, { from: '2026-07-01', kmRate: 0.38, mealAllowance: 14 }]))
      .toEqual([{ from: '', kmRate: 0.3, mealAllowance: 14 }, { from: '2026-07-01', kmRate: 0.38, mealAllowance: 14 }]);
  });
  test('Satz am Stichtag', () => {
    expect(rateFor(rates, '2026-06-30').kmRate).toBe(0.3);
    expect(rateFor(rates, '2026-07-01').kmRate).toBe(0.38);
    expect(rateFor(rates, '2027-05-05').mealAllowance).toBe(16);
    expect(rateFor(rates, '2020-01-01').kmRate).toBe(0.3);
  });
  test('bis zum Tag vor dem nächsten Zeitraum', () => {
    expect([until(rates, 0), until(rates, 1), until(rates, 2)]).toEqual(['2026-06-30', '2026-12-31', '']);
    expect(periodsFor(rates, ['2026-06-29', '2026-07-02']).map((p) => p.rate.from)).toEqual(['', '2026-07-01']);
  });
  test('alte Einstellungen mit einem festen Satz', () => {
    expect(ratesFromSettings({ kmRate: 0.35, mealAllowance: 12 })).toEqual([{ from: '', kmRate: 0.35, mealAllowance: 12 }]);
    expect(ratesFromSettings({})).toEqual([{ from: '', kmRate: 0.3, mealAllowance: 14 }]);
  });
  test('jede Fahrt mit dem Satz ihres Datums, auch innerhalb einer Woche', () => {
    const hist: History = {
      '2026-06-29': {
        label: 'x', total: 200,
        days: [
          { iso: '2026-06-30', label: 'Di 30.06.2026', km: 100, gt8: true },
          { iso: '2026-07-01', label: 'Mi 01.07.2026', km: 100, gt8: false },
        ],
      },
    };
    const rows = allDays(hist, { start: '', end: '', rates });
    expect(rows.map((r) => r.kmMoney)).toEqual([30, 38]);
    expect(totals(rows)).toMatchObject({ kmMoney: 68, meal: 14, sum: 82 });
  });
});
