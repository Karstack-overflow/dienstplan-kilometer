// Wochenlogik: Abgleich mit gespeicherten Wochen und Kilometerberechnung.
import { addressKey, sameAddress } from './address';
import { mondayKey, shortAddr } from './format';
import { leg, type RouteCache } from './routing';
import { isLong } from './shift';
import type { DayRecord, PlanDay, ReportRow, Week, Workplace } from './types';

export type DateRange = [from: string, to: string];

/** Zeitraum aus dem Dateinamen, z. B. „TourPlan-20261207-20261212.pdf“. Ein einzelnes Datum steht für einen Tag. */
export function planRange(fileName: string): DateRange | null {
  const m = fileName.match(/(?<!\d)(20\d\d)(\d\d)(\d\d)(?:-(20\d\d)(\d\d)(\d\d))?(?!\d)/);
  if (!m) return null;
  const from = `${m[1]}-${m[2]}-${m[3]}`;
  return [from, m[4] ? `${m[4]}-${m[5]}-${m[6]}` : from];
}

/** Adressen zum Vergleichen, ohne direkte Wiederholungen. */
const routeKey = (stops: string[]) => stops.map(addressKey).filter((k, i, r) => k !== r[i - 1]).join('|');

/**
 * Gleicht einen neu eingelesenen Plan mit der gespeicherten Woche ab.
 * Unveränderte Tage übernehmen die Korrekturen von früher, auch „> 8 Std“.
 * Gilt der Plan nur für einen Teil der Woche (range), bleiben die übrigen gespeicherten Tage erhalten.
 * Gibt die Liste der Änderungen zurück, oder null, wenn die Woche noch nicht gespeichert war.
 */
export function mergeWithSaved(nd: PlanDay[], saved: Week | undefined, range: DateRange | null = null): string[] | null {
  if (!saved?.plan) return null;
  const old = new Map(saved.plan.map((d) => [d.iso, d]));
  const changes: string[] = [];
  for (const d of nd) {
    const o = old.get(d.iso);
    if (!o) {
      if (d.stops.length) changes.push(d.label + ': neu');
      continue;
    }
    const orig = o.orig ?? [];
    if (routeKey(orig) === routeKey(d.stops)) {
      d.stops = o.stops.slice();
      // Der Haken bleibt, wenn er von Hand gesetzt wurde. War er nur der Vorschlag aus dem Plan, gilt der neue.
      const suggested = o.shift && !!o.gt8 === isLong(o.shift);
      if (d.shift && suggested && d.gt8 !== !!o.gt8) changes.push(d.label + (d.gt8 ? ': jetzt über 8 Std' : ': nicht mehr über 8 Std'));
      else d.gt8 = !!o.gt8;
    } else {
      changes.push(
        d.label + ': ' + (orig.length === d.stops.length ? 'Adressen geändert' : `geändert (${orig.length} → ${d.stops.length} Einsatzorte)`),
      );
      if (!d.shift) d.gt8 = !!o.gt8;
    }
  }
  for (const o of saved.plan) {
    if (nd.some((d) => d.iso === o.iso)) continue;
    if (range && (o.iso < range[0] || o.iso > range[1])) nd.push({ ...o, stops: o.stops.slice() });
    else changes.push(o.label + ': entfällt');
  }
  nd.sort((a, b) => a.iso.localeCompare(b.iso));
  return changes;
}

/** Route eines Tages: Start, Einsatzorte (ohne direkte Wiederholungen), Ende. */
function dayRoute(d: PlanDay, start: string, end: string): string[] {
  const stops = d.stops.map((s) => s.trim()).filter(Boolean).filter((a, i, r) => i === 0 || !sameAddress(a, r[i - 1]));
  return [start, ...stops, end];
}

const isWorkplace = (x: string, workplaces: Workplace[]) => workplaces.some((w) => w.addr.trim() && sameAddress(x, w.addr));

/** Weg zwischen Wohnung (Start oder Ende) und einem Dienstsitz, in beide Richtungen. */
function isCommute(a: string, b: string, start: string, end: string, workplaces: Workplace[]): boolean {
  if (sameAddress(a, b)) return false;
  const home = (x: string) => sameAddress(x, start) || sameAddress(x, end);
  const work = (x: string) => isWorkplace(x, workplaces);
  return (home(a) && work(b)) || (work(a) && home(b));
}

/** Tag, an dem nur Dienstsitze ohne Verpflegungspauschale angefahren werden. */
export function onlyWorkplace(stops: string[], workplaces: Workplace[]): boolean {
  const s = stops.filter((x) => x.trim());
  return s.length > 0 && s.every((x) => isWorkplace(x, workplaces.filter((w) => !w.meal)));
}

export interface CalcResult {
  key: string;
  week: Week;
}

export async function calculate(
  days: PlanDay[],
  start: string,
  end: string,
  cache: RouteCache,
  progress: (text: string) => void = () => {},
  workplaces: Workplace[] = [],
): Promise<CalcResult> {
  const act = days.filter((d) => d.stops.some((s) => s.trim()));
  if (!act.length) throw new Error('Keine Adressen zum Berechnen vorhanden.');
  const rows: ReportRow[] = [];
  const recs: DayRecord[] = [];
  let total = 0;
  for (const d of act) {
    const route = dayRoute(d, start, end);
    let sum = 0;
    for (let i = 0; i < route.length - 1; i++) {
      progress(`Berechne ${d.label}: Strecke ${i + 1} von ${route.length - 1} …`);
      const commute = isCommute(route[i], route[i + 1], start, end, workplaces);
      let km = 0;
      let commuteKm: number | undefined;
      if (!commute) km = (await leg(route[i], route[i + 1], cache, true)).km;
      // Die Entfernung zum Dienstsitz ist nur für die Steuer. Fehlt sie, soll die Woche trotzdem fertig werden.
      else commuteKm = await leg(route[i], route[i + 1], cache, true).then((l) => l.km, () => undefined);
      sum += km;
      rows.push({ t: 'leg', day: i ? '' : d.label, from: shortAddr(route[i]), to: shortAddr(route[i + 1]), km, a: route[i], b: route[i + 1], iso: d.iso, ...(commute ? { commute, commuteKm } : {}) });
    }
    const noMeal = !!d.gt8 && onlyWorkplace(d.stops, workplaces);
    rows.push({ t: 'sub', day: '', from: 'Summe ' + d.label, to: d.gt8 ? '> 8 Std' + (noMeal ? ', Dienstsitz: keine Verpflegung' : '') : '', km: sum, iso: d.iso });
    total += sum;
    recs.push({ iso: d.iso, label: d.label, km: sum, gt8: !!d.gt8, ...(noMeal ? { noMeal } : {}) });
  }
  const first = act[0].label.slice(3);
  const last = act[act.length - 1].label.slice(3);
  rows.push({ t: 'tot', day: 'Gesamt', from: '', to: '', km: total });
  const week: Week = {
    label: first + ' bis ' + last,
    total,
    days: recs,
    rows,
    start,
    end,
    plan: act.map((d) => ({
      label: d.label,
      iso: d.iso,
      gt8: !!d.gt8,
      stops: d.stops.map((s) => s.trim()).filter(Boolean),
      orig: (d.orig ?? []).slice(),
      shift: d.shift ?? null,
    })),
  };
  return { key: mondayKey(act[0].iso), week };
}
