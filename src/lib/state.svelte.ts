// Gemeinsamer Zustand der App und alle Aktionen, die Daten speichern.
import * as db from './db';
import { parseBackup, makeBackup } from './backup';
import { readLines } from './pdftext';
import { customers, hasStreet, parse, printedAt } from './parser';
import { checkAddress, NotFound } from './routing';
import { calculate, combinePlans, mergeWithSaved, planRange, type PlanFile } from './week';
import { DEFAULT_SETTINGS, type History, type PlanDay, type ReportRow, type Settings } from './types';
import { canCheck, editEntry, mergeBook, resolve, respell, sameAddress, sameSite, withName, type BookEntry } from './address';
import { mondayKey, plural, shortAddr } from './format';
import { DEFAULT_CAR, type Car } from './carcost';

export type Tab = 'woche' | 'verlauf' | 'auto' | 'einstellungen';

export const app = $state({
  ready: false,
  tab: 'woche' as Tab,
  settings: { ...DEFAULT_SETTINGS } as Settings,
  book: [] as BookEntry[],
  /** Kundennamen aus dem zuletzt eingelesenen Plan. Sie kommen beim Berechnen ins Adressbuch. */
  planNames: [] as BookEntry[],
  /** Fortschritt der Adressprüfung, leer wenn keine läuft. */
  checking: '',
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
  msg: { text: 'PDFs werden nur auf deinem Gerät gelesen.', err: false, list: [] as string[] },
  busy: false,
});

const plain = <T>(v: T): T => $state.snapshot(v) as T;

export function say(text: string, err = false, list: string[] = []) {
  app.msg = { text, err, list };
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
    app.book = d.book;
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

function setBook(book: BookEntry[]) {
  app.book = book;
  return persist(() => db.kvSet('book', plain(app.book)));
}

export const removeFromBook = (addr: string) => setBook(app.book.filter((b) => b.addr !== addr));

/** „Name, Straße 1“ für Berichte und Export. */
export const placeShort = (addr: string) => withName(app.book, addr, shortAddr(addr));
export const placeFull = (addr: string) => withName(app.book, addr);
export const nameRows = (rows: ReportRow[]): ReportRow[] =>
  rows.map((r) => (r.t === 'leg' && r.a && r.b ? { ...r, from: placeShort(r.a), to: placeShort(r.b) + (r.commute ? ' (Arbeitsweg)' : '') } : r));

/**
 * Gleicht ungeprüfte Adressen mit OpenStreetMap ab und übernimmt die amtliche Schreibweise.
 * Ohne Verbindung bleibt der Rest ungeprüft (complete = false).
 */
async function checkBook(book: BookEntry[], only: (e: BookEntry) => boolean, step: (text: string) => void) {
  const out = book.map((e) => ({ ...e }));
  const todo = out.filter((e) => !e.checked && only(e));
  for (const [i, e] of todo.entries()) {
    step(`Prüfe Adresse ${i + 1} von ${todo.length} …`);
    if (!canCheck(e.addr)) {
      e.checked = 'no';
      continue;
    }
    try {
      const official = await checkAddress(e.addr, db.routeCache);
      if (official && official !== e.addr) await db.copyRoutes(e.addr, official);
      e.checked = official ? 'ok' : 'no';
      if (official) e.addr = official;
    } catch {
      return { book: out, complete: false };
    }
  }
  return { book: out, complete: true };
}

/** Übernimmt die Schreibweise des Adressbuchs für die Standardadressen. */
function respellSettings() {
  const before = JSON.stringify(app.settings);
  const { start, end, workplaces } = app.settings;
  app.settings.start = respell(app.book, start);
  app.settings.end = respell(app.book, end);
  app.settings.workplaces = workplaces.map((w) => ({ ...w, addr: respell(app.book, w.addr) }));
  if (JSON.stringify(app.settings) !== before) saveSettings();
}

/** Prüft alle offenen und bisher nicht bestätigten Adressen. false: Verbindung fehlte. */
export async function checkAll(addr?: string): Promise<boolean> {
  if (app.checking || app.busy) return true;
  app.checking = 'Prüfe Adressen …';
  try {
    const fresh = plain(app.book).map((e) => (e.checked === 'no' && !addr ? { ...e, checked: undefined } : e));
    const r = await checkBook(fresh, (e) => !addr || e.addr === addr, (t) => (app.checking = t));
    // Ohne Verbindung behält der Rest seinen alten Stand.
    await setBook(mergeBook([], r.book.map((e, i) => ({ ...e, checked: e.checked ?? app.book[i].checked }))));
    respellSettings();
    return r.complete;
  } finally {
    app.checking = '';
  }
}

export async function updateAddress(old: string, addr: string, name: string) {
  await setBook(editEntry(plain(app.book), old, addr, name));
  const e = app.book.find((b) => sameAddress(b.addr, addr));
  if (e && !e.checked) await checkAll(e.addr);
}

/** Dienstsitze, die im Plan mit abweichender PLZ stehen, auf die Adresse aus den Einstellungen setzen. Gibt einen Hinweis zurück. */
function alignWorkplaces(days: PlanDay[]): string {
  let n = 0;
  for (const d of days)
    d.stops = d.stops.map((s) => {
      const w = app.settings.workplaces.find((x) => x.addr.trim() && sameSite(x.addr, s))?.addr;
      if (!w || sameAddress(w, s)) return s;
      n++;
      return w;
    });
  return n ? ` Bei ${plural(n, 'Fahrt', 'Fahrten')} zum Dienstsitz stand eine andere PLZ im Plan, sie wurde angepasst.` : '';
}

interface LoadedPlan extends PlanFile {
  names: BookEntry[];
}

async function readPlan(file: File): Promise<LoadedPlan> {
  const lines = await readLines(file);
  const days = parse(lines);
  if (!days.length) throw new Error('Keine Tage erkannt. Ist das ein Dienstplan im bekannten Format?');
  days.forEach((d) => (d.orig = d.stops.slice()));
  return { days, printed: printedAt(lines), range: planRange(file.name), names: customers(lines).map((c) => ({ ...c, auto: true })) };
}

const weekOf = (p: LoadedPlan) => mondayKey(p.days[0].iso);

/** Führt die Pläne einer Woche zusammen, gleicht sie mit der gespeicherten Woche ab und vereinheitlicht die Adressen. */
function prepareWeek(key: string, plans: LoadedPlan[]) {
  const { days, ranges } = combinePlans(plans);
  const changes = mergeWithSaved(days, app.weeks[key] && plain(app.weeks[key]), ranges);
  // Bekannte Adressen in der Schreibweise des Adressbuchs übernehmen, neue untereinander angleichen.
  const known = mergeBook(plain(app.book), days.flatMap((d) => d.stops).map((addr) => ({ addr })));
  days.forEach((d) => (d.stops = d.stops.map((s) => resolve(known, s))));
  const aligned = alignWorkplaces(days);
  return {
    days,
    changes,
    aligned,
    stops: days.reduce((a, d) => a + d.stops.length, 0),
    noStreet: days.reduce((a, d) => a + d.stops.filter((x) => !hasStreet(x)).length, 0),
  };
}

/** Liest einen Dienstplan zum Prüfen ein. Mit expectKey muss das PDF zu dieser gespeicherten Woche gehören. */
export async function loadPdf(file: File, expectKey: string | null = null) {
  if (app.busy) return;
  app.tab = 'woche';
  app.reportKey = null;
  say('Dienstplan wird gelesen …');
  try {
    const plan = await readPlan(file);
    const key = weekOf(plan);
    if (expectKey && key !== expectKey)
      return say(`Das PDF gehört zu einer anderen Woche (${plan.days[0].label.slice(3)}). Bitte das PDF für ${app.weeks[expectKey]?.label} wählen.`, true);
    const { days, changes, aligned, stops, noStreet } = prepareWeek(key, [plan]);
    if (!stops)
      return say(`Im Plan ab ${days[0].label} stehen keine Einsatzorte, zum Beispiel wegen Urlaub oder Bereitschaft. Es gibt nichts zu berechnen.` +
        (app.weeks[key] ? ' Die Woche ist schon gespeichert. Gilt sie nicht mehr, ändere oder lösche sie im Verlauf.' : ''));
    app.planNames = plan.names;
    app.days = days;
    setPlanRoute(app.weeks[key]?.start, app.weeks[key]?.end);
    let t = `${plural(stops, 'Einsatzort', 'Einsatzorte')} an ${plural(days.filter((d) => d.stops.length).length, 'Tag', 'Tagen')} erkannt.` + aligned;
    if (noStreet) t += ` Bei ${plural(noStreet, 'Einsatzort', 'Einsatzorten')} fehlt die Straße – bitte prüfen (rot markiert).`;
    if (changes)
      t += ' Diese Woche war bereits gespeichert. ' +
        (changes.length ? 'Änderungen im Dienstplan: ' + changes.join('; ') + '.' : 'Der Dienstplan ist unverändert.') +
        ' Mit „Kilometer berechnen“ wird die gespeicherte Woche aktualisiert.';
    say(t);
  } catch (e) {
    say('PDF konnte nicht gelesen werden: ' + (e as Error).message, true);
  }
}

/** Liest mehrere Dienstpläne ein und berechnet und speichert jede Woche. */
export async function loadPdfs(files: File[]) {
  if (app.busy || !files.length) return;
  if (files.length === 1) return loadPdf(files[0]);
  app.tab = 'woche';
  if (!app.settings.start.trim()) return say('Bitte zuerst unter „Einstellungen“ deine Wohnadresse eintragen. Danach kannst du mehrere PDFs auf einmal einlesen.', true);
  app.busy = true;
  app.reportKey = null;
  app.days = [];
  // Viele neue Adressen dauern einige Minuten. Solange soll das Handy nicht einschlafen.
  const lock = await navigator.wakeLock?.request('screen').catch(() => undefined);
  const notes: string[] = [];
  let saved = 0;
  let empty = 0;
  let stopped = '';
  try {
    const byWeek = new Map<string, LoadedPlan[]>();
    for (const [i, f] of files.entries()) {
      say(`Lese PDF ${i + 1} von ${files.length} …`);
      try {
        const p = await readPlan(f);
        byWeek.set(weekOf(p), [...(byWeek.get(weekOf(p)) ?? []), p]);
      } catch (e) {
        notes.push(`${f.name}: ${(e as Error).message}`);
      }
    }
    const weeks = [...byWeek].sort(([a], [b]) => a.localeCompare(b));
    for (const [i, [key, plans]] of weeks.entries()) {
      const old = app.weeks[key];
      const w = prepareWeek(key, plans);
      const label = 'Woche ab ' + w.days[0].label;
      if (!w.stops) {
        empty++;
        if (old) notes.push(`${label}: Im neuen Plan stehen keine Einsatzorte. Die gespeicherte Woche ist unverändert, bitte prüfen.`);
        continue;
      }
      const start = old?.start || app.settings.start.trim();
      const end = old?.end || app.settings.end.trim() || start;
      try {
        const r = await computeWeek(w.days, plans.flatMap((p) => p.names), start, end, (t) => say(`Woche ${i + 1} von ${weeks.length}: ${t}`));
        if (!r.ok) {
          stopped = 'Der Speicher ist voll oder gesperrt.';
          break;
        }
        saved++;
        if (w.changes?.length) notes.push(`${label}: ${w.changes.join('; ')}`);
        if (w.noStreet) notes.push(`${label}: Bei ${plural(w.noStreet, 'Einsatzort', 'Einsatzorten')} fehlt die Straße.`);
      } catch (e) {
        if (!(e instanceof NotFound)) {
          stopped = (e as Error).message;
          break;
        }
        notes.push(`${label}: nicht gespeichert. ${e.message}. Bitte dieses PDF einzeln einlesen und die Adresse korrigieren.`);
      }
    }
    const done = `${plural(saved, 'Woche', 'Wochen')} berechnet und im Verlauf gespeichert` + (empty ? `, ${empty} ohne Einsatzorte.` : '.');
    if (stopped) say(`Abgebrochen: ${stopped} ${done} Lies die PDFs später noch einmal ein, bekannte Strecken gehen dann schnell.`, true, notes);
    else say(`Fertig: ${done}` + (notes.length ? ' Bitte ansehen:' : ''), false, notes);
  } catch (e) {
    say((e as Error).message, true, notes);
  } finally {
    app.busy = false;
    lock?.release().catch(() => {});
  }
}

/** Start und Ende für den Plan: aus der gespeicherten Woche, sonst aus den Einstellungen. */
export function setPlanRoute(start = app.settings.start, end = app.settings.end) {
  app.planStart = start;
  app.planEnd = end;
  app.planRoundTrip = !end.trim() || sameAddress(end.trim(), start.trim());
}

export function openWeek(key: string) {
  const w = app.weeks[key];
  if (!w?.plan) return;
  app.days = w.plan.map((d) => ({ ...d, stops: d.stops.slice(), orig: (d.orig ?? []).slice() }));
  const aligned = alignWorkplaces(app.days);
  app.planNames = [];
  setPlanRoute(w.start, w.end);
  app.reportKey = null;
  app.tab = 'woche';
  say(`Woche ${w.label} geöffnet. Änderungen vornehmen und „Kilometer berechnen“ tippen, um sie zu speichern.${aligned}`);
}

export function showReport(key: string) {
  app.reportKey = key;
  app.tab = 'woche';
}

/** Prüft neue Adressen, berechnet die Woche und speichert sie. Ins Adressbuch kommt nur, was sich berechnen lässt. */
async function computeWeek(plan: PlanDay[], names: BookEntry[], start: string, end: string, step: (text: string) => void) {
  const stops = plan.flatMap((d) => d.stops).filter((s) => s.trim());
  let book = mergeBook(plain(app.book), [...stops, start, end].map((addr) => ({ addr })));
  book = mergeBook(book, names.filter((n) => stops.some((s) => sameAddress(resolve(book, s), resolve(book, n.addr)))));
  const used = new Set([...stops.map((s) => resolve(book, s)), respell(book, start), respell(book, end)]);
  book = mergeBook([], (await checkBook(book, (e) => used.has(e.addr), step)).book);
  const days = plan.map((d) => ({ ...d, stops: d.stops.map((s) => resolve(book, s)) }));
  const workplaces = app.settings.workplaces.map((w) => ({ ...w, addr: resolve(book, w.addr) }));
  const { key, week } = await calculate(days, respell(book, start), respell(book, end), db.routeCache, step, workplaces);
  await setBook(book);
  respellSettings();
  app.weeks[key] = week;
  return { key, week, ok: await persist(() => db.saveWeek(key, plain(week))) };
}

/** Berechnet die Woche, die gerade bearbeitet wird. */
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
    const { key, week, ok } = await computeWeek(plain(app.days), plain(app.planNames), start, end, (t) => say(t));
    // Haken und Abwesenheit im Plan zeigen, wie sie gespeichert sind.
    for (const p of week.plan ?? []) {
      const d = app.days.find((x) => x.iso === p.iso);
      if (d) [d.gt8, d.away] = [p.gt8, p.away];
    }
    app.reportKey = key;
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
  setBook(mergeBook(plain(app.book), b.book));
  if (!app.settings.start && !app.settings.end) {
    app.settings.start = b.settings.start;
    app.settings.end = b.settings.end;
    app.settings.roundTrip = b.settings.roundTrip;
  }
  if (!app.settings.workplaces.some((w) => w.addr.trim())) app.settings.workplaces = b.settings.workplaces;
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
