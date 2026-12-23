// Erkennt Tage und Einsatzorte in den Textzeilen eines Dienstplans.
import { sameAddress } from './address';
import { modernize } from './oldplan';
import { isLong, shiftFrom, shiftFromJobs } from './shift';
import type { PlanDay } from './types';

const WEEKDAYS: Record<string, string> = {
  mo: 'Mo', montag: 'Mo', di: 'Di', dienstag: 'Di', mi: 'Mi', mittwoch: 'Mi', do: 'Do', donnerstag: 'Do',
  fr: 'Fr', freitag: 'Fr', sa: 'Sa', samstag: 'Sa', sonnabend: 'Sa', so: 'So', sonntag: 'So',
};

// „Mo 07.12.2026“, „Mo. 07.12.26“, „Montag, 07.12.2026“
const DAY = /^(Mo|Di|Mi|Do|Fr|Sa|So|Montag|Dienstag|Mittwoch|Donnerstag|Freitag|Samstag|Sonnabend|Sonntag)\.?,?\s+(\d\d)\.(\d\d)\.(\d{4}|\d\d)(?!\d)/;

// Straßennamen mit typischer Endung, z. B. „Hauptstraße 12“, „Berliner Str. 5 a“, „Lindenweg 7“.
const STREET_NAME = /(?:[A-ZÄÖÜ][\wäöüß-]*\s(?:Str\.|Straße|Weg|Platz|Allee|Gasse|Ring|Damm)|[\wäöüÄÖÜß-]*(?:[Ss]tr\.|[Ss]traße|[Ss]trasse|weg|platz|allee|gasse|ring|damm))/;
const STREET = new RegExp(STREET_NAME.source + '\\s*\\d+\\s?[a-zA-Z]?\\b');
const STREET_END = new RegExp(STREET_NAME.source + '$');
const HOUSE_NUMBER = /^\d{1,4}\s?[a-zA-Z]?$/;

// PLZ und Ort am Zeilenende, z. B. „12345 Berlin“ oder „79098 Freiburg im Breisgau“.
const PLZ = /(?:^|[\s,])(\d{5})\s+([A-ZÄÖÜ][A-Za-zÄÖÜäöüß.\-/ ()]*?)\s*$/;

// Andere Straßennamen direkt vor der PLZ: „Am Markt 3“, „Unter den Linden 1“, „Platz der Republik 3“.
const WORD = '[A-ZÄÖÜ][\\wäöüß.\\-]*';
const LINK = '(?:den|der|dem|des|am|im|an|auf|bei|zum|zur|von|vom|in|und)';
const PREFIX = '(?:Am|An|Im|In|Zum|Zur|Auf|Vor|Bei|Unter|Hinter|Obere|Untere|Alte|Neue)';
const GEN = new RegExp(`((?:${PREFIX}\\s)?${WORD}(?:\\s${LINK}\\s${WORD})*\\s*\\d+\\s?[a-zA-Z]?)\\s*$`);

// Was nach dem Ort noch in der Zeile stehen kann: Telefonnummern und Uhrzeiten.
const TRAILER = /(?:\s+(?:\+?\d[\d/ -]{5,}|\d\d:\d\d(?:\s*-\s*\d\d:\d\d)?))+\s*$/;
const TIMES = /\d\d:\d\d(-\d\d:\d\d)?/g;
const PHONE = /\b0\d{2,5}[/ ]?\d{4,}\b/g;
// Eine Zeile, die nur aus einer Straße besteht, z. B. „Lerchenwiese 2“.
const STREET_LINE = new RegExp(`^\\s*(?:(?:${STREET.source})|(?:${PREFIX}\\s)?${WORD}(?:\\s${LINK}\\s${WORD})*\\s*\\d+\\s?[a-zA-Z]?)\\s*$`);

/** true, wenn eine Adresse eine Straße enthält. Ohne Straße landet die Route in der Ortsmitte. */
export function hasStreet(addr: string): boolean {
  return !/^\s*\d{5}\s/.test(addr || '');
}

// Zusatz zwischen Straße und Hausnummer, z. B. „Musterstraße (L123) 5“.
const ROAD_NOTE = /\s*\([^)]*\)(?=\s*\d)/g;

const clean = (line: string) => line.replace(TRAILER, '').replace(ROAD_NOTE, '').replace(/[\s,;]+$/, '');

function dayFrom(m: RegExpMatchArray): PlanDay {
  const wd = WEEKDAYS[m[1].toLowerCase()];
  const year = m[4].length === 2 ? '20' + m[4] : m[4];
  return { label: `${wd} ${m[2]}.${m[3]}.${year}`, iso: `${year}-${m[3]}-${m[2]}`, gt8: false, stops: [], shift: null };
}

/**
 * Liest die Adresse aus einer Zeile, oder null, wenn dort keine PLZ mit Ort steht.
 * Fehlt die Straße, wird sie in der Zeile davor oder danach gesucht (next2 ist die übernächste Zeile).
 */
function addressFrom(line: string, prev?: string, next?: string, next2?: string): string | null {
  const l = clean(line);
  const m = l.match(PLZ);
  if (!m || m.index === undefined) return null;
  // Ohne Uhrzeiten, sonst wird aus „Musterstraße 02:00“ die Hausnummer 02.
  const before = l.slice(0, m.index).replace(TIMES, ' ').trimEnd();
  const s = before.match(STREET);
  let st = s ? s[0].trim() : '';
  if (!st) {
    const rest = before.replace(PHONE, ' ').replace(/[\s,;]+$/, '').replace(/\s+/g, ' ').trim();
    const g = rest.match(GEN);
    if (g) st = g[1].trim();
  }
  if (!st) {
    // Straße ohne Hausnummer: Sie kann in die nächste Zeile gerutscht sein.
    const name = before.match(STREET_END)?.[0].trim();
    if (name) st = next && HOUSE_NUMBER.test(next) ? name + ' ' + next : name;
  }
  if (!st && prev && !PLZ.test(clean(prev)) && !DAY.test(prev)) {
    const q = prev.match(STREET);
    if (q) st = q[0].trim();
  }
  // Straße in der Zeile danach – aber nicht, wenn sie schon zur nächsten PLZ-Zeile gehört.
  if (!st && next && STREET_LINE.test(next) && !(next2 && PLZ.test(clean(next2)))) st = next.trim();
  return (st ? st + ', ' : '') + m[1] + ' ' + m[2].trim();
}

/** true, wenn der Kopf des Dienstplans eine Spalte „Dauer“ hat. */
function hasDurationColumn(lines: string[]): boolean {
  const first = lines.findIndex((l) => DAY.test(l));
  return lines.slice(0, first < 0 ? lines.length : first).some((l) => /\bDauer\b/i.test(l));
}

// Zeile über der Adresse: Position, Auftragsnummer, Name, Uhrzeit.
const CUSTOMER = /^\d{1,2}\s+\d{5,}\s+(.+?)\s+\d\d:\d\d(?!\d)/;

/** Adressen mit dem Kundennamen aus der Zeile darüber. Ein Eintrag je Auftrag. */
export function customers(lines: string[]): { addr: string; name: string }[] {
  lines = modernize(lines);
  if (!hasDurationColumn(lines)) return [];
  return lines.flatMap((line, i) => {
    const name = lines[i - 1]?.match(CUSTOMER)?.[1];
    // Mit einem Paragrafen steht dort eine Tätigkeit, kein Name.
    if (!name || /§/.test(name)) return [];
    const addr = addressFrom(line, lines[i - 1], lines[i + 1], lines[i + 2]);
    return addr && hasStreet(addr) ? [{ addr, name }] : [];
  });
}

/** Druckdatum aus dem Kopf des Plans als sortierbarer Text, leer wenn es fehlt. */
export function printedAt(lines: string[]): string {
  for (const l of lines) {
    const m = l.match(/^Dienstplan\b.*\s(\d\d)\.(\d\d)\.(20\d\d) (\d\d:\d\d(?::\d\d)?)$/);
    if (m) return `${m[3]}-${m[2]}-${m[1]} ${m[4]}`;
  }
  return '';
}

export function parse(lines: string[]): PlanDay[] {
  lines = modernize(lines);
  const durations = hasDurationColumn(lines);
  const out: PlanDay[] = [];
  const dayLines: string[][] = [];
  let cur: PlanDay | null = null;
  lines.forEach((line, i) => {
    const m = line.match(DAY);
    if (m) {
      const d = dayFrom(m);
      const existing = out.findIndex((x) => x.iso === d.iso);
      if (existing >= 0) {
        cur = out[existing];
        dayLines[existing].push(line.slice(m[0].length));
      } else {
        cur = d;
        out.push(d);
        dayLines.push([line.slice(m[0].length)]);
      }
      return;
    }
    if (!cur) return;
    dayLines[out.indexOf(cur)].push(line);
    const addr = addressFrom(line, i > 0 ? lines[i - 1] : undefined, lines[i + 1], lines[i + 2]);
    if (addr && !(cur.stops.length && sameAddress(cur.stops[cur.stops.length - 1], addr))) cur.stops.push(addr);
  });
  out.forEach((d, i) => {
    d.shift = (durations ? shiftFromJobs : shiftFrom)(dayLines[i]);
    d.gt8 = isLong(d);
  });
  return out;
}
