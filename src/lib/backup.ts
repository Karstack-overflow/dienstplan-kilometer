// Sicherung als JSON. Liest auch Sicherungen der alten Version (version 1).
import { DEFAULT_SETTINGS, type History, type Leg, type Settings, type Week } from './types';

export const BACKUP_APP = 'dienstplan-kilometer';

export interface Backup {
  app: typeof BACKUP_APP;
  version: 2;
  exported: string;
  settings: Settings;
  book: string[];
  hist: History;
  geo: Record<string, [number, number]>;
  leg: Record<string, Leg>;
}

export function makeBackup(d: Omit<Backup, 'app' | 'version' | 'exported'>, now = new Date()): Backup {
  return { app: BACKUP_APP, version: 2, exported: now.toISOString(), ...d };
}

const isObj = (v: unknown): v is Record<string, any> => v !== null && typeof v === 'object' && !Array.isArray(v);
const ISO = /^\d{4}-\d\d-\d\d$/;
const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : d);

export function isValidWeek(w: unknown): w is Week {
  return (
    isObj(w) &&
    typeof w.label === 'string' &&
    typeof w.total === 'number' &&
    Array.isArray(w.days) &&
    w.days.every((d: unknown) => isObj(d) && ISO.test(d.iso) && typeof d.km === 'number')
  );
}

/** Prüft eine Sicherung und bringt sie in das aktuelle Format. Wirft bei ungültigen Dateien. */
export function parseBackup(text: string): Backup {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('Die Datei ist keine gültige Sicherung.');
  }
  if (!isObj(data) || data.app !== BACKUP_APP || !isObj(data.hist)) {
    throw new Error('Die Datei ist keine Sicherung von Dienstplan-Kilometer.');
  }
  const hist: History = {};
  for (const [k, w] of Object.entries(data.hist)) if (ISO.test(k) && isValidWeek(w)) hist[k] = w;

  const s = isObj(data.settings) ? data.settings : data; // Version 1 hatte start/end auf oberster Ebene.
  const settings: Settings = {
    start: typeof s.start === 'string' ? s.start : '',
    end: typeof s.end === 'string' ? s.end : '',
    kmRate: num(s.kmRate, DEFAULT_SETTINGS.kmRate),
    mealAllowance: num(s.mealAllowance, DEFAULT_SETTINGS.mealAllowance),
  };

  // Wochen ohne eigene Adressen nutzten die Adressen aus den Einstellungen dieser Sicherung.
  for (const w of Object.values(hist)) {
    if (w.start === undefined && settings.start) w.start = settings.start;
    if (w.end === undefined && settings.end) w.end = settings.end;
  }

  const geo: Record<string, [number, number]> = {};
  if (isObj(data.geo))
    for (const [k, v] of Object.entries(data.geo))
      if (Array.isArray(v) && v.length === 2 && v.every((x) => typeof x === 'number')) geo[k] = [v[0], v[1]];

  const leg: Record<string, Leg> = {};
  if (isObj(data.leg))
    for (const [k, v] of Object.entries(data.leg)) {
      if (typeof v === 'number') leg[k] = { km: v };
      else if (isObj(v) && typeof v.km === 'number') leg[k] = typeof v.line === 'string' ? { km: v.km, line: v.line } : { km: v.km };
    }

  const book = Array.isArray(data.book) ? data.book.filter((a: unknown): a is string => typeof a === 'string' && !!a.trim()) : [];
  return { app: BACKUP_APP, version: 2, exported: typeof data.exported === 'string' ? data.exported : '', settings, book, hist, geo, leg };
}
