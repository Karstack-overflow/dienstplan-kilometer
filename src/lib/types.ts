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
}

/** Ergebnis eines Fahrtages, wie es im Verlauf gespeichert wird. */
export interface DayRecord {
  iso: string;
  label: string;
  km: number;
  gt8: boolean;
  /** Über 8 Std, aber nur in der Heimwerkstatt: keine Verpflegungspauschale. */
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

export interface Settings {
  /** Wohnadresse: Start jeder Tagesroute. */
  start: string;
  /** Ende jeder Tagesroute. Bei roundTrip immer gleich start. */
  end: string;
  /** Fahrten enden wieder an der Startadresse. */
  roundTrip: boolean;
  /** Heimwerkstatt (Arbeitsstätte). Der Weg von und zur Wohnung zählt 0 km. */
  workplace: string;
  /** Kilometergeld und Verpflegungspauschale mit Gültigkeitszeitraum. */
  rates: RatePeriod[];
}

export const DEFAULT_SETTINGS: Settings = {
  start: '',
  end: '',
  roundTrip: true,
  workplace: '',
  rates: [{ ...DEFAULT_RATE }],
};

/** Bringt gespeicherte Einstellungen (auch ältere ohne roundTrip) in die aktuelle Form. */
export function normalizeSettings(s: Partial<Settings>, rates: RatePeriod[]): Settings {
  const start = typeof s.start === 'string' ? s.start : '';
  const end = typeof s.end === 'string' ? s.end : '';
  const workplace = typeof s.workplace === 'string' ? s.workplace : '';
  const roundTrip = typeof s.roundTrip === 'boolean' ? s.roundTrip : !end.trim() || end.trim() === start.trim();
  return { start, end: roundTrip ? start : end, roundTrip, workplace, rates };
}

/** Zwischengespeicherte Strecke: Kilometer und (optional) Linienverlauf für die Karte. */
export interface Leg {
  km: number;
  line?: string;
}
