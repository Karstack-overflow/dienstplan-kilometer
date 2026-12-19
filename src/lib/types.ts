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
  start: string;
  end: string;
  /** Erstattung pro gefahrenem Kilometer in Euro. */
  kmRate: number;
  /** Verpflegungspauschale für Tage mit mehr als 8 Stunden in Euro. */
  mealAllowance: number;
}

export const DEFAULT_SETTINGS: Settings = {
  start: '',
  end: '',
  kmRate: 0.3,
  mealAllowance: 14,
};

/** Zwischengespeicherte Strecke: Kilometer und (optional) Linienverlauf für die Karte. */
export interface Leg {
  km: number;
  line?: string;
}
