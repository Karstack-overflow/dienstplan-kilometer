// Gemeinsamer Zustand der App und alle Aktionen, die Daten speichern.
import * as db from './db';
import { parseBackup, makeBackup } from './backup';
import { readLines } from './pdftext';
import { hasStreet, parse } from './parser';
import { calculate, mergeWithSaved } from './week';
import { DEFAULT_SETTINGS, type History, type PlanDay, type Settings } from './types';
import { dedupeAddresses, matcher } from './address';
import { mondayKey, plural } from './format';
import { DEFAULT_CAR, type Car } from './carcost';

export type Tab = 'woche' | 'verlauf' | 'auto' | 'einstellungen';

export const app = $state({
  ready: false,
  tab: 'woche' as Tab,
  settings: { ...DEFAULT_SETTINGS } as Settings,
  book: [] as string[],
  /** Angaben für die Autokosten. */
  car: { ...DEFAULT_CAR } as Car,
  weeks: {} as History,
  lastBackup: null as string | null,
  storageError: '',
  /** Plan, der gerade bearbeitet wird. */
  days: [] as PlanDay[],
  /** Start- und Endadresse für den Plan, der gerade bearbeitet wird. */
  planStart: '',
  planEnd: '',
  /** Diese Woche endet wieder an der Startadresse. */
  planRoundTrip: true,
  /** Schlüssel der Woche, deren Bericht gerade angezeigt wird. */
  reportKey: null as string | null,
  msg: { text: 'Das PDF wird nur auf deinem Gerät gelesen.', err: false },
  busy: false,
});

const plain = <T>(v: T): T => $state.snapshot(v) as T;

export function say(text: string, err = false) {
  app.msg = { text, err };
}

/** Führt eine Speicheraktion aus. Schlägt sie fehl, erscheint ein dauerhafter Hinweis. */
async function persist(fn: () => Promise<unknown>): Promise<boolean> {
  try {
    await fn();
    return true;
  } catch (e) {
    app.storageError = 'Daten konnten nicht gespeichert werden: ' + ((e as Error).message || 'Speicher voll oder gesperrt') +
      '. Bitte unter „Einstellungen“ eine Sicherung exportieren.';
    return false;
  }
}

export async function init() {
  try {
    const d = await db.loadAll();
    app.settings = d.settings;
    app.book = dedupeAddresses(d.book);
    if (app.book.length !== d.book.length) persist(() => db.kvSet('book', plain(app.book)));
    app.weeks = d.weeks;
    app.lastBackup = d.lastBackup;
    app.car = d.car;
  } catch (e) {
    app.storageError = 'Der Speicher dieses Browsers ist nicht verfügbar (' + (e as Error).message + '). Daten werden nicht gespeichert.';
  }
  navigator.storage?.persist?.().catch(() => {});
  app.ready = true;
}

export const saveSettings = () => persist(() => db.kvSet('settings', plain(app.settings)));

let carTimer: ReturnType<typeof setTimeout> | undefined;
/** Speichert die Autokosten kurz nach der letzten Eingabe. */
export function saveCar() {
  clearTimeout(carTimer);
  carTimer = setTimeout(() => persist(() => db.kvSet('car', plain(app.car))), 300);
}

function addToBook(...addrs: string[]) {
  const next = dedupeAddresses([...app.book, ...addrs]);
  if (JSON.stringify(next) === JSON.stringify(app.book)) return;
  app.book = next;
  persist(() => db.kvSet('book', plain(app.book)));
}

export function removeFromBook(a: string) {
  app.book = app.book.filter((b) => b !== a);
  persist(() => db.kvSet('book', plain(app.book)));
}

/** Liest einen Dienstplan. Mit expectKey muss das PDF zu dieser gespeicherten Woche gehören. */
export async function loadPdf(file: File, expectKey: string | null = null) {
  app.tab = 'woche';
  app.reportKey = null;
  say('Dienstplan wird gelesen …');
  try {
    const nd = parse(await readLines(file));
    if (!nd.some((d) => d.stops.length)) return say('Keine Einsatzorte erkannt. Ist das ein Dienstplan im bekannten Format?', true);
    nd.forEach((d) => (d.orig = d.stops.slice()));
    const key = mondayKey(nd[0].iso);
    if (expectKey && key !== expectKey)
      return say(`Das PDF gehört zu einer anderen Woche (${nd[0].label.slice(3)}). Bitte das PDF für ${app.weeks[expectKey]?.label} wählen.`, true);
    const changes = mergeWithSaved(nd, app.weeks[key]);
    // Bekannte Adressen in der Schreibweise des Adressbuchs übernehmen, neue untereinander angleichen.
    const known = matcher(dedupeAddresses([...app.book, ...nd.flatMap((d) => d.stops)]));
    nd.forEach((d) => (d.stops = d.stops.map(known)));
    app.days = nd;
    setPlanRoute(app.weeks[key]?.start, app.weeks[key]?.end);
    const n = nd.reduce((a, d) => a + d.stops.length, 0);
    let t = `${plural(n, 'Einsatzort', 'Einsatzorte')} an ${plural(nd.filter((d) => d.stops.length).length, 'Tag', 'Tagen')} erkannt.`;
    const noStreet = nd.reduce((a, d) => a + d.stops.filter((x) => !hasStreet(x)).length, 0);
    if (noStreet) t += ` Bei ${plural(noStreet, 'Einsatzort', 'Einsatzorten')} fehlt die Straße – bitte prüfen (rot markiert).`;
    const long = nd.filter((d) => d.gt8).length;
    if (long && !changes) t += ` ${plural(long, 'Tag', 'Tage')} über 8 Stunden anhand der Dienstzeiten vorgemerkt.`;
    if (changes)
      t += ' Diese Woche war bereits gespeichert. ' +
        (changes.length ? 'Änderungen im Dienstplan: ' + changes.join('; ') + '.' : 'Der Dienstplan ist unverändert.') +
        ' Mit „Kilometer berechnen“ wird die gespeicherte Woche aktualisiert.';
    say(t);
  } catch (e) {
    say('PDF konnte nicht gelesen werden: ' + (e as Error).message, true);
  }
}

/** Start und Ende für den Plan: aus der gespeicherten Woche, sonst aus den Einstellungen. */
export function setPlanRoute(start = app.settings.start, end = app.settings.end) {
  app.planStart = start;
  app.planEnd = end;
  app.planRoundTrip = !end.trim() || end.trim() === start.trim();
}

export function openWeek(key: string) {
  const w = app.weeks[key];
  if (!w?.plan) return;
  app.days = w.plan.map((d) => ({ ...d, stops: d.stops.slice(), orig: (d.orig ?? []).slice() }));
  setPlanRoute(w.start, w.end);
  app.reportKey = null;
  app.tab = 'woche';
  say(`Woche ${w.label} geöffnet. Änderungen vornehmen und „Kilometer berechnen“ tippen, um sie zu speichern.`);
}

export function showReport(key: string) {
  app.reportKey = key;
  app.tab = 'woche';
}

export async function calc() {
  const start = app.planStart.trim() || app.settings.start.trim();
  const end = app.planRoundTrip ? start : app.planEnd.trim() || app.settings.end.trim();
  if (!start || !end) return say('Bitte die Start- und Endadresse für diese Woche eintragen.', true);
  // Beim ersten Mal die Adressen auch als Standard übernehmen.
  if (!app.settings.start.trim()) {
    app.settings.start = start;
    app.settings.end = end;
    app.settings.roundTrip = start === end;
    saveSettings();
  }
  app.busy = true;
  try {
    // Auch von Hand eingetippte Adressen angleichen. Die Schreibweise der Startadresse bleibt.
    const known = matcher([...dedupeAddresses([...app.book, ...app.days.flatMap((d) => d.stops)]), end, start]);
    const days = plain(app.days).map((d) => ({ ...d, stops: d.stops.map(known) }));
    const { key, week } = await calculate(days, start, known(end), db.routeCache, (t) => say(t));
    addToBook(start, end, ...week.plan!.flatMap((d) => d.stops));
    app.weeks[key] = week;
    app.reportKey = key;
    const ok = await persist(() => db.saveWeek(key, plain(week)));
    if (ok) say(`Fertig: ${week.total.toLocaleString('de-DE', { maximumFractionDigits: 1 })} km. Die Woche ist im Verlauf gespeichert.`);
    else say('Berechnet, aber die Woche konnte nicht gespeichert werden – bitte Sicherung exportieren.', true);
  } catch (e) {
    say((e as Error).message, true);
  } finally {
    app.busy = false;
  }
}

export async function removeWeek(key: string) {
  delete app.weeks[key];
  if (app.reportKey === key) app.reportKey = null;
  await persist(() => db.deleteWeek(key));
}

export async function exportBackup(): Promise<{ blob: Blob; name: string; done: () => Promise<void> }> {
  const [geo, leg] = await Promise.all([db.loadGeo(), db.loadLegs()]);
  const b = makeBackup({ settings: plain(app.settings), book: plain(app.book), hist: plain(app.weeks), geo, leg, car: plain(app.car) });
  return {
    blob: new Blob([JSON.stringify(b)], { type: 'application/json' }),
    name: `Dienstplan-Kilometer-Sicherung-${b.exported.slice(0, 10)}.json`,
    done: async () => {
      app.lastBackup = b.exported;
      await persist(() => db.kvSet('lastBackup', b.exported));
    },
  };
}

/** Liest eine Sicherung. confirm entscheidet, ob übernommen wird. Gibt die Zahl der Wochen zurück. */
export async function importBackup(text: string, confirm: (weeks: number, replaced: number) => boolean): Promise<number | null> {
  const b = parseBackup(text);
  const keys = Object.keys(b.hist);
  const replaced = keys.filter((k) => app.weeks[k]).length;
  if (!confirm(keys.length, replaced)) return null;
  Object.assign(app.weeks, b.hist);
  addToBook(...b.book);
  if (!app.settings.start && !app.settings.end) {
    app.settings.start = b.settings.start;
    app.settings.end = b.settings.end;
    app.settings.roundTrip = b.settings.roundTrip;
  }
  // Autokosten nur übernehmen, solange hier noch nichts eingetragen ist.
  const carUnset = JSON.stringify(plain(app.car)) === JSON.stringify(DEFAULT_CAR);
  if (b.car && carUnset) app.car = b.car;
  const [geo, legs] = await Promise.all([db.loadGeo(), db.loadLegs()]);
  const ok = await persist(async () => {
    await db.saveWeeks(b.hist);
    await db.mergeGeo(Object.fromEntries(Object.entries(b.geo).filter(([k]) => !geo[k])));
    await db.mergeLegs(Object.fromEntries(Object.entries(b.leg).filter(([k]) => !legs[k])));
    await db.kvSet('settings', plain(app.settings));
    if (b.car && carUnset) await db.kvSet('car', plain(app.car));
  });
  if (!ok) throw new Error('Die Daten konnten nicht vollständig gespeichert werden.');
  return keys.length;
}
