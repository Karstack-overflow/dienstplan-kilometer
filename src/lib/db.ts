// Speicherung in IndexedDB. Beim ersten Start werden die Daten der alten Version aus localStorage übernommen.
import { openDB, type IDBPDatabase } from 'idb';
import { DEFAULT_SETTINGS, normalizeSettings, type History, type Leg, type Settings, type Week } from './types';
import { normalizeBook, type BookEntry } from './address';
import type { RouteCache } from './routing';
import { ratesFromSettings } from './rates';
import { normalizeCar, type Car } from './carcost';

const DB_NAME = 'dienstplan-kilometer';

type Stores = 'kv' | 'weeks' | 'geo' | 'legs';
let dbp: Promise<IDBPDatabase> | null = null;

function db() {
  dbp ??= openDB(DB_NAME, 1, {
    upgrade(d) {
      for (const s of ['kv', 'weeks', 'geo', 'legs']) d.createObjectStore(s);
    },
  });
  return dbp;
}

/** Nur für Tests: Verbindung schließen und vergessen. */
export async function _reset() {
  if (dbp) (await dbp).close();
  dbp = null;
}

async function getAll<T>(store: Stores): Promise<Record<string, T>> {
  const d = await db();
  const tx = d.transaction(store);
  const [keys, values] = await Promise.all([tx.store.getAllKeys(), tx.store.getAll()]);
  return Object.fromEntries(keys.map((k, i) => [String(k), values[i] as T]));
}

async function putMany(store: Stores, entries: [string, unknown][]) {
  const d = await db();
  const tx = d.transaction(store, 'readwrite');
  await Promise.all([...entries.map(([k, v]) => tx.store.put(v, k)), tx.done]);
}

const kvGet = async <T>(key: string): Promise<T | undefined> => (await db()).get('kv', key);
export const kvSet = async (key: string, v: unknown) => void (await db()).put('kv', v, key);

const loadWeeks = () => getAll<Week>('weeks');
export const saveWeek = async (key: string, w: Week) => void (await db()).put('weeks', w, key);
export const saveWeeks = (h: History) => putMany('weeks', Object.entries(h));
export const deleteWeek = async (key: string) => (await db()).delete('weeks', key);

export const loadGeo = () => getAll<[number, number]>('geo');
export const loadLegs = () => getAll<Leg>('legs');
export const mergeGeo = (g: Record<string, [number, number]>) => putMany('geo', Object.entries(g));
export const mergeLegs = (l: Record<string, Leg>) => putMany('legs', Object.entries(l));

export const routeCache: RouteCache = {
  getGeo: async (a) => (await db()).get('geo', a),
  setGeo: async (a, v) => void (await db()).put('geo', v, a),
  getLeg: async (k) => (await db()).get('legs', k),
  setLeg: async (k, v) => void (await db()).put('legs', v, k),
};

/** Neue Schreibweise derselben Adresse: gespeicherte Position und Strecken mitnehmen. */
export async function copyRoutes(from: string, to: string) {
  const [geo, legs] = await Promise.all([loadGeo(), loadLegs()]);
  if (geo[from] && !geo[to]) await mergeGeo({ [to]: geo[from] });
  const add: Record<string, Leg> = {};
  for (const [k, v] of Object.entries(legs)) {
    const ends = k.split(' > ');
    if (!ends.includes(from)) continue;
    const key = ends.map((e) => (e === from ? to : e)).join(' > ');
    if (!legs[key]) add[key] = v;
  }
  await mergeLegs(add);
}

export interface Loaded {
  settings: Settings;
  book: BookEntry[];
  weeks: History;
  lastBackup: string | null;
  car: Car;
}

export async function loadAll(): Promise<Loaded> {
  await migrateFromLocalStorage();
  await stampWeekAddresses();
  const [settings, book, weeks, lastBackup, car] = await Promise.all([
    kvGet<Settings>('settings'),
    kvGet<unknown>('book'),
    loadWeeks(),
    kvGet<string>('lastBackup'),
    kvGet<unknown>('car'),
  ]);
  // Ältere Einstellungen hatten nur einen festen Satz (kmRate, mealAllowance).
  const s = settings ?? DEFAULT_SETTINGS;
  return {
    settings: normalizeSettings(s, ratesFromSettings(s)),
    book: normalizeBook(book),
    weeks,
    lastBackup: lastBackup ?? null,
    car: normalizeCar(car),
  };
}

/**
 * Ältere Wochen haben keine eigene Start- und Endadresse und nutzten die aus den Einstellungen.
 * Einmalig die aktuellen Adressen eintragen, damit sie sich bei einem Umzug nicht mitändern.
 */
async function stampWeekAddresses() {
  if (await kvGet('stamped')) return;
  const s = await kvGet<Settings>('settings');
  if (!s?.start && !s?.end) return; // Noch keine Adressen – beim nächsten Start erneut versuchen.
  const weeks = await loadWeeks();
  const changed = Object.entries(weeks)
    .filter(([, w]) => w.start === undefined || w.end === undefined)
    .map(([k, w]): [string, Week] => [k, { ...w, start: w.start ?? s.start, end: w.end ?? s.end }]);
  if (changed.length) await putMany('weeks', changed);
  await kvSet('stamped', new Date().toISOString());
}

/** Übernimmt einmalig die Daten der alten Version. localStorage bleibt als Rückfall unverändert. */
export async function migrateFromLocalStorage(ls: Storage | undefined = globalThis.localStorage) {
  if (await kvGet('migrated')) return;
  const read = <T>(k: string): T | undefined => {
    try {
      const v = ls?.getItem(k);
      return v ? (JSON.parse(v) as T) : undefined;
    } catch {
      return undefined;
    }
  };
  const hist = read<History>('hist');
  const geo = read<Record<string, [number, number]>>('geo');
  const legs = read<Record<string, number>>('leg');
  const book = read<string[]>('book');
  const settings: Settings = normalizeSettings({ start: read<string>('start') ?? '', end: read<string>('end') ?? '' }, structuredClone(DEFAULT_SETTINGS.rates));

  if (hist) await saveWeeks(hist);
  if (geo) await mergeGeo(geo);
  if (legs) await mergeLegs(Object.fromEntries(Object.entries(legs).map(([k, km]) => [k, { km }])));
  if (book) await kvSet('book', book);
  if (!(await kvGet('settings'))) await kvSet('settings', settings);
  const lastBackup = read<string>('lastBackup');
  if (lastBackup) await kvSet('lastBackup', lastBackup);
  await kvSet('migrated', new Date().toISOString());
}
