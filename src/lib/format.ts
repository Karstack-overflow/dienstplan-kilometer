export const MONTHS_SHORT = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];

const km1 = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const eur = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });
const dec3 = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
const int = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 0 });
const dec2 = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const monthLong = new Intl.DateTimeFormat('de-DE', { month: 'long', year: 'numeric', timeZone: 'UTC' });

export const fmtKm = (n: number) => km1.format(n);
/** Euro-Betrag. In PDFs „EUR“ statt „€“, damit es mit jeder Schrift klappt. */
export const fmtEur = (n: number) => eur.format(n);
export const fmtEurPlain = (n: number) => dec2.format(n) + ' EUR';
export const fmtDec2 = (n: number) => dec2.format(n);
/** Betrag pro Kilometer mit drei Nachkommastellen. */
export const fmtPerKm = (n: number) => dec3.format(n) + ' €';
export const fmtPerKmPlain = (n: number) => dec3.format(n) + ' EUR';
export const fmtInt = (n: number) => int.format(n);

/** 2026-12-07 → 07.12.2026 */
export const isoToDe = (iso: string) => iso.split('-').reverse().join('.');

/** 2026-12 → Dezember 2026 */
export const monthName = (ym: string) => monthLong.format(new Date(ym + '-01T00:00:00Z'));

export const fmtMinutes = (m: number) => Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0');

/** Montag der Woche als YYYY-MM-DD. */
export function mondayKey(iso: string): string {
  const d = new Date(iso + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

/** Kurzform einer Adresse: nur der Teil vor dem ersten Komma. */
export const shortAddr = (a: string) => a.split(',')[0].replace(/\s+/g, ' ');

export const plural = (n: number, one: string, many: string) => n + ' ' + (n === 1 ? one : many);
export const longDaysLabel = (n: number) => plural(n, 'Tag', 'Tage') + ' > 8 Std';
