// Auswertungen pro Tag, Monat und Jahr, inklusive Kilometergeld und Verpflegungspauschale.
import type { DayRecord, History, Settings } from './types';
import { rateFor } from './rates';

export interface DayRow extends DayRecord {
  /** Wochenschlüssel (Montag), aus dem der Tag stammt. */
  week: string;
  route: string[];
  kmMoney: number;
  meal: number;
}

export interface Totals {
  km: number;
  days: number;
  long: number;
  kmMoney: number;
  meal: number;
  sum: number;
}

export interface MonthStats extends Totals {
  key: string;
  rows: DayRow[];
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Alle Fahrtage aus dem Verlauf, nach Datum sortiert. */
export function allDays(hist: History, s: Pick<Settings, 'rates' | 'start' | 'end'>): DayRow[] {
  const rows: DayRow[] = [];
  for (const [week, w] of Object.entries(hist)) {
    for (const d of w.days) {
      const plan = w.plan?.find((p) => p.iso === d.iso);
      const start = w.start ?? s.start;
      const end = w.end ?? s.end;
      const rate = rateFor(s.rates, d.iso);
      rows.push({
        ...d,
        // Zählt nur Tage mit Anspruch auf Verpflegung, damit Anzahl und Betrag zusammenpassen.
        gt8: d.gt8 && !d.noMeal,
        week,
        route: plan ? [start, ...plan.stops, end].filter(Boolean) : [],
        kmMoney: round2(d.km * rate.kmRate),
        meal: d.gt8 && !d.noMeal ? rate.mealAllowance : 0,
      });
    }
  }
  return rows.sort((a, b) => a.iso.localeCompare(b.iso));
}

export function totals(rows: DayRow[]): Totals {
  const t = { km: 0, days: rows.length, long: 0, kmMoney: 0, meal: 0, sum: 0 };
  for (const r of rows) {
    t.km += r.km;
    t.long += r.gt8 ? 1 : 0;
    t.kmMoney += r.kmMoney;
    t.meal += r.meal;
  }
  t.kmMoney = round2(t.kmMoney);
  t.meal = round2(t.meal);
  t.sum = round2(t.kmMoney + t.meal);
  return t;
}

/** Monate (YYYY-MM) mit ihren Fahrtagen und Summen. */
export function byMonth(rows: DayRow[]): Record<string, MonthStats> {
  const groups: Record<string, DayRow[]> = {};
  for (const r of rows) (groups[r.iso.slice(0, 7)] ??= []).push(r);
  return Object.fromEntries(Object.entries(groups).map(([key, rs]) => [key, { key, rows: rs, ...totals(rs) }]));
}

export const years = (rows: DayRow[]) => [...new Set(rows.map((r) => r.iso.slice(0, 4)))].sort().reverse();
