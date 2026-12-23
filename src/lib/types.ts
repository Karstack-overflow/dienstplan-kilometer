import { DEFAULT_RATE, type RatePeriod } from './rates';

/** Erkannte Dienstzeit eines Tages, z. B. 06:00–15:30. */
export interface Shift {
  start: string;
  end: string;
  minutes: number;
}

/** Ein Tag im Dienstplan, so wie er bearbeitet wird. */
export interface PlanDay {
  label: string;
  iso: string;
  gt8: boolean;
  stops: string[];
  /** Einsatzorte, wie sie im PDF standen (zum Erkennen von Änderungen). */
  orig?: string[];
  shift?: Shift | null;
  /** Abwesenheit in Minuten: Dienstzeit mit An- und Abfahrt. Steht nach dem Berechnen fest. */
  away?: number;
}

/** Ergebnis eines Fahrtages, wie es im Verlauf gespeichert wird. */
export interface DayRecord {
  iso: string;
  label: string;
  km: number;
  gt8: boolean;
  /** Über 8 Std, aber nur am Dienstsitz: keine Verpflegungspauschale. */
  noMeal?: boolean;
}

/** Eine Zeile im Wochenreport. */
export interface ReportRow {
  t: 'leg' | 'sub' | 'tot';
  day: string;
  from: string;
  to: string;
  km: number;
  /** Nur bei t === 'leg': vollständige Adressen für die Karte. */
  a?: string;
  b?: string;
  iso?: string;
  /** Arbeitsweg, zählt 0 km. */
  commute?: boolean;
  /** Tatsächliche Entfernung des Arbeitswegs, für die Steuererklärung. */
  commuteKm?: number;
}

/** Eine gespeicherte Woche. Der Schlüssel ist das Datum des Montags (YYYY-MM-DD). */
export interface Week {
  label: string;
  total: number;
  days: DayRecord[];
  plan?: PlanDay[];
  rows?: ReportRow[];
  start?: string;
  end?: string;
}

export type History = Record<string, Week>;

export interface Workplace {
  addr: string;
  /** Auch an Tagen nur an diesem Standort gibt es über 8 Std Verpflegungspauschale. */
  meal: boolean;
}

export interface Settings {
  /** Wohnadresse: Start jeder Tagesroute. */
  start: string;
  /** Ende jeder Tagesroute. Bei roundTrip immer gleich start. */
  end: string;
  /** Fahrten enden wieder an der Startadresse. */
  roundTrip: boolean;
  /** Dienstsitze. Der Weg von und zur Wohnung zählt 0 km. */
  workplaces: Workplace[];
  /** Kilometergeld und Verpflegungspauschale mit Gültigkeitszeitraum. */
  rates: RatePeriod[];
}

export const DEFAULT_SETTINGS: Settings = {
  start: '',
  end: '',
  roundTrip: true,
  workplaces: [],
  rates: [{ ...DEFAULT_RATE }],
};

/** Bringt gespeicherte Einstellungen (auch ältere ohne roundTrip) in die aktuelle Form. */
export function normalizeSettings(s: Partial<Settings> & { workplace?: unknown }, rates: RatePeriod[]): Settings {
  const start = typeof s.start === 'string' ? s.start : '';
  const end = typeof s.end === 'string' ? s.end : '';
  // Vorher gab es nur einen Dienstsitz (workplace).
  const list: Partial<Workplace>[] = Array.isArray(s.workplaces) ? s.workplaces : [{ addr: s.workplace as string }];
  const workplaces = list.filter((w) => typeof w?.addr === 'string' && w.addr.trim()).map((w) => ({ addr: w.addr!, meal: w.meal === true }));
  const roundTrip = typeof s.roundTrip === 'boolean' ? s.roundTrip : !end.trim() || end.trim() === start.trim();
  return { start, end: roundTrip ? start : end, roundTrip, workplaces, rates };
}

/** Zwischengespeicherte Strecke: Kilometer und (optional) Linienverlauf für die Karte. */
export interface Leg {
  km: number;
  /** Fahrzeit in Minuten, laut OpenStreetMap ohne Stau. */
  min?: number;
  line?: string;
}
