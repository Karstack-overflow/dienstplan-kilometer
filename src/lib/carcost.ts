// Autokosten pro Kilometer: Vollkosten des eigenen Autos gegen die Erstattung der Dienstfahrten.
import { rateFor, type RatePeriod } from './rates';
import type { DayRow } from './stats';

/** Woher die dienstlichen Kilometer kommen. */
export type KmSource = 'hochrechnung' | 'verlauf' | 'manuell';

export interface Car {
  name: string;
  /** Privat gefahrene km pro Jahr. */
  kmPrivate: number;
  /** Dienstliche km pro Jahr, nur bei eigener Angabe. */
  kmBusiness: number;
  kmSource: KmSource;
  price: number;
  residual: number;
  /** Nutzungsdauer in Jahren. */
  years: number;
  insurance: number;
  tax: number;
  /** Verbrauch in l/100 km. */
  consumption: number;
  /** Spritpreis in €/l. */
  fuelPrice: number;
  /** Wartung und Reparatur pro Jahr. */
  maintenance: number;
}

export const DEFAULT_CAR: Car = {
  name: 'Mein Auto',
  kmPrivate: 12000,
  kmBusiness: 8000,
  kmSource: 'hochrechnung',
  price: 25000,
  residual: 10000,
  years: 8,
  insurance: 600,
  tax: 150,
  consumption: 7,
  fuelPrice: 1.75,
  maintenance: 700,
};

const SOURCES: KmSource[] = ['hochrechnung', 'verlauf', 'manuell'];
const NUMS = ['kmPrivate', 'kmBusiness', 'price', 'residual', 'years', 'insurance', 'tax', 'consumption', 'fuelPrice', 'maintenance'] as const;

/** Übernimmt gültige Werte, der Rest kommt aus den Vorgaben. */
export function normalizeCar(v: unknown): Car {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const car: Car = { ...DEFAULT_CAR };
  if (typeof o.name === 'string') car.name = o.name.slice(0, 80);
  if (SOURCES.includes(o.kmSource as KmSource)) car.kmSource = o.kmSource as KmSource;
  for (const k of NUMS) {
    const n = o[k];
    if (typeof n === 'number' && Number.isFinite(n) && n >= 0) car[k] = n;
  }
  return car;
}

export interface BusinessKm {
  km: number;
  /** Erstattung für diese Kilometer. */
  refund: number;
  /** Faktor, mit dem der Verlauf aufs Jahr hochgerechnet wurde (1 = keine Hochrechnung). */
  factor: number;
  /** Erfasster Zeitraum im Verlauf, Montag der ersten bis Sonntag der letzten Woche. */
  from: string;
  to: string;
}

const DAY = 86400000;
const utc = (iso: string) => Date.parse(iso + 'T00:00:00Z');
const addDays = (iso: string, n: number) => new Date(utc(iso) + n * DAY).toISOString().slice(0, 10);
const daysBetween = (a: string, b: string) => Math.round((utc(b) - utc(a)) / DAY) + 1;

/**
 * Dienstliche Kilometer und Erstattung eines Jahres.
 * Bei der Hochrechnung zählt der Zeitraum von der ersten bis zur letzten erfassten Woche,
 * Wochen ohne Fahrten dazwischen (Urlaub) also mit.
 */
export function businessKm(car: Car, rows: DayRow[], year: string, rates: RatePeriod[], today = new Date()): BusinessKm {
  if (car.kmSource === 'manuell' || !rows.length) {
    const end = `${year}-12-31`;
    const now = today.toISOString().slice(0, 10);
    const rate = rateFor(rates, now < end ? now : end);
    return { km: car.kmBusiness, refund: round2(car.kmBusiness * rate.kmRate), factor: 1, from: '', to: '' };
  }
  const km = rows.reduce((a, r) => a + r.km, 0);
  const refund = rows.reduce((a, r) => a + r.kmMoney, 0);
  const first = `${year}-01-01`, last = `${year}-12-31`;
  const from = [rows[0].week, first].sort()[1];
  const to = [addDays(rows[rows.length - 1].week, 6), last].sort()[0];
  const factor = car.kmSource === 'hochrechnung' ? daysBetween(first, last) / daysBetween(from, to) : 1;
  return { km: km * factor, refund: round2(refund * factor), factor, from, to };
}

export type CostKind = 'fix' | 'var';
export interface CostItem {
  label: string;
  amount: number;
  kind: CostKind;
}

export interface CarCost {
  km: number;
  kmBusiness: number;
  kmPrivate: number;
  /** Anteil der dienstlichen km (0 bis 1). */
  share: number;
  items: CostItem[];
  fixed: number;
  variable: number;
  total: number;
  /** Kosten, die auf die Dienstfahrten entfallen. */
  businessCost: number;
  refund: number;
  /** Erstattung minus Kosten der Dienstfahrten. */
  result: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Kosten pro km; 0 wenn nicht gefahren wurde. */
export const perKm = (c: CarCost, amount: number) => (c.km > 0 ? amount / c.km : 0);

export function carCost(car: Car, kmBusiness: number, refund: number): CarCost {
  const km = kmBusiness + car.kmPrivate;
  const share = km > 0 ? kmBusiness / km : 0;
  const items: CostItem[] = [
    { label: 'Abschreibung', amount: car.years > 0 ? Math.max(0, car.price - car.residual) / car.years : 0, kind: 'fix' },
    { label: 'Versicherung', amount: car.insurance, kind: 'fix' },
    { label: 'Kfz-Steuer', amount: car.tax, kind: 'fix' },
    { label: 'Sprit', amount: (km * car.consumption * car.fuelPrice) / 100, kind: 'var' },
    { label: 'Wartung & Reparatur', amount: car.maintenance, kind: 'var' },
  ];
  const sum = (k: CostKind) => items.filter((i) => i.kind === k).reduce((a, i) => a + i.amount, 0);
  const fixed = sum('fix');
  const variable = sum('var');
  const total = fixed + variable;
  const businessCost = total * share;
  return { km, kmBusiness, kmPrivate: car.kmPrivate, share, items, fixed, variable, total, businessCost, refund, result: refund - businessCost };
}

export interface CostRow {
  label: string;
  amount: number;
  sum: boolean;
}

/** Zeilen der Auswertung: Fixkosten, Summe, variable Kosten, Summe, Gesamtkosten. */
export function costRows(c: CarCost): CostRow[] {
  const part = (k: CostKind) => c.items.filter((i) => i.kind === k).map((i) => ({ label: i.label, amount: i.amount, sum: false }));
  return [
    ...part('fix'),
    { label: 'Summe Fixkosten', amount: c.fixed, sum: true },
    ...part('var'),
    { label: 'Summe variable Kosten', amount: c.variable, sum: true },
    { label: 'Gesamtkosten', amount: c.total, sum: true },
  ];
}
