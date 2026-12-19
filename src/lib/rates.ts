// Pauschalen mit Gültigkeitszeitraum. Ein Zeitraum gilt ab seinem Datum bis zum Tag vor dem nächsten.

export interface RatePeriod {
  /** Gültig ab (YYYY-MM-DD). Leer beim ersten Zeitraum: gilt für alles davor. */
  from: string;
  /** Erstattung pro gefahrenem Kilometer in Euro. */
  kmRate: number;
  /** Verpflegungspauschale für Tage mit mehr als 8 Stunden in Euro. */
  mealAllowance: number;
}

export const DEFAULT_RATE: RatePeriod = { from: '', kmRate: 0.3, mealAllowance: 14 };

const ISO = /^\d{4}-\d\d-\d\d$/;
const amount = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : d);

/** Sortiert, entfernt doppelte Daten (der spätere Eintrag gewinnt) und sorgt für einen ersten Zeitraum ohne Datum. */
export function normalizeRates(input: unknown): RatePeriod[] {
  const list = Array.isArray(input) ? input : [];
  const byFrom = new Map<string, RatePeriod>();
  for (const r of list) {
    if (!r || typeof r !== 'object') continue;
    const from = typeof r.from === 'string' && ISO.test(r.from) ? r.from : '';
    byFrom.set(from, { from, kmRate: amount(r.kmRate, DEFAULT_RATE.kmRate), mealAllowance: amount(r.mealAllowance, DEFAULT_RATE.mealAllowance) });
  }
  const out = [...byFrom.values()].sort((a, b) => a.from.localeCompare(b.from));
  if (!out.length) return [{ ...DEFAULT_RATE }];
  // Der früheste Zeitraum gilt auch für alles davor.
  out[0] = { ...out[0], from: '' };
  return out;
}

/** Liest die Sätze aus gespeicherten Einstellungen, auch im alten Format mit einem einzigen Satz. */
export function ratesFromSettings(s: unknown): RatePeriod[] {
  const o = (s && typeof s === 'object' ? s : {}) as Record<string, unknown>;
  if (Array.isArray(o.rates) && o.rates.length) return normalizeRates(o.rates);
  return normalizeRates([{ from: '', kmRate: o.kmRate, mealAllowance: o.mealAllowance }]);
}

/** Der Satz, der an einem Tag galt. */
export function rateFor(rates: RatePeriod[], iso: string): RatePeriod {
  let hit = rates[0] ?? DEFAULT_RATE;
  for (const r of rates) if (r.from <= iso) hit = r;
  return hit;
}

/** Letzter Tag eines Zeitraums (Tag vor dem nächsten), oder '' wenn er offen ist. */
export function until(rates: RatePeriod[], i: number): string {
  const next = rates[i + 1];
  if (!next) return '';
  const d = new Date(next.from + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

/** Die Zeiträume, die für diese Tage gebraucht werden, in Reihenfolge. */
export function periodsFor(rates: RatePeriod[], isos: string[]): { rate: RatePeriod; until: string }[] {
  const used = new Set(isos.map((iso) => rateFor(rates, iso)));
  return rates.map((rate, i) => ({ rate, until: until(rates, i) })).filter((p) => used.has(p.rate));
}
