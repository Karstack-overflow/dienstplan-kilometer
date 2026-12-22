// CSV-Export für Excel und Numbers: Semikolon, Dezimalkomma, UTF-8 mit BOM.
import { isoToDe } from './format';
import type { DayRow } from './stats';

const n2 = (n: number) => n.toFixed(2).replace('.', ',');
const WD = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];

function cell(v: string): string {
  return /[";\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
}

export function toCsv(rows: DayRow[], label: (addr: string) => string = (a) => a): string {
  const head = ['Datum', 'Wochentag', 'Kilometer', 'Mehr als 8 Std', 'Kilometergeld EUR', 'Verpflegung EUR', 'Summe EUR', 'Route'];
  const lines = [head];
  for (const r of rows) {
    lines.push([
      isoToDe(r.iso),
      WD[new Date(r.iso + 'T00:00:00Z').getUTCDay()],
      n2(r.km),
      r.gt8 || r.noMeal ? 'ja' : 'nein',
      n2(r.kmMoney),
      n2(r.meal),
      n2(r.kmMoney + r.meal),
      r.route.map(label).join(' → '),
    ]);
  }
  return '\ufeff' + lines.map((l) => l.map(cell).join(';')).join('\r\n') + '\r\n';
}
