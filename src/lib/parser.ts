// Erkennt Tage, Einsatzorte und Dienstzeiten in den Textzeilen eines Dienstplans.
import type { PlanDay, Shift } from './types';

const WEEKDAYS: Record<string, string> = {
  mo: 'Mo', montag: 'Mo', di: 'Di', dienstag: 'Di', mi: 'Mi', mittwoch: 'Mi', do: 'Do', donnerstag: 'Do',
  fr: 'Fr', freitag: 'Fr', sa: 'Sa', samstag: 'Sa', sonnabend: 'Sa', so: 'So', sonntag: 'So',
};

// „Mo 07.12.2026“, „Mo. 07.12.26“, „Montag, 07.12.2026“
const DAY = /^(Mo|Di|Mi|Do|Fr|Sa|So|Montag|Dienstag|Mittwoch|Donnerstag|Freitag|Samstag|Sonnabend|Sonntag)\.?,?\s+(\d\d)\.(\d\d)\.(\d{4}|\d\d)(?!\d)/;

// Straßennamen mit typischer Endung, z. B. „Hauptstraße 12“, „Berliner Str. 5 a“, „Lindenweg 7“.
const STREET = /(?:[A-ZÄÖÜ][\wäöüß-]*\s(?:Str\.|Straße)|[\wäöüÄÖÜß-]*(?:[Ss]tr\.|[Ss]traße|[Ss]trasse|weg|platz|allee|gasse|ring|damm))\s*\d+\s?[a-zA-Z]?\b/;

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
const RANGE = /(?<![\d:.])([01]?\d|2[0-3]):([0-5]\d)\s*(?:-|–|bis)\s*([01]?\d|2[0-3]):([0-5]\d)(?![\d:])/g;
const CLOCK = /(?<![\d:.])([01]?\d|2[0-3]):([0-5]\d)(?![\d:])/g;
const DURATION = /(?<![\d:.])(\d{1,2}):([0-5]\d)(?![\d:])/g;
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
  const before = l.slice(0, m.index);
  const s = before.match(STREET);
  let st = s ? s[0].trim() : '';
  if (!st) {
    const rest = before.replace(TIMES, ' ').replace(PHONE, ' ').replace(/[\s,;]+$/, '').replace(/\s+/g, ' ').trim();
    const g = rest.match(GEN);
    if (g) st = g[1].trim();
  }
  if (!st && prev && !PLZ.test(clean(prev)) && !DAY.test(prev)) {
    const q = prev.match(STREET);
    if (q) st = q[0].trim();
  }
  // Straße in der Zeile danach – aber nicht, wenn sie schon zur nächsten PLZ-Zeile gehört.
  if (!st && next && STREET_LINE.test(next) && !(next2 && PLZ.test(clean(next2)))) st = next.trim();
  return (st ? st + ', ' : '') + m[1] + ' ' + m[2].trim();
}

/**
 * Ermittelt die Dienstzeit aus allen Uhrzeiten eines Tages.
 * Alle Zeiten und Zeitspannen werden auf eine 24-Stunden-Uhr gelegt. Die längste Lücke dazwischen
 * ist die dienstfreie Zeit, der Rest ist der Dienst. So klappt es unabhängig von der Reihenfolge
 * und auch bei Diensten über Mitternacht.
 */
export function shiftFrom(lines: string[], durations = false): Shift | null {
  const covered = new Array<boolean>(1440).fill(false);
  const mark = (a: number, b: number) => {
    for (let m = a; ; m = (m + 1) % 1440) {
      covered[m] = true;
      if (m === b) break;
    }
  };
  let count = 0;
  let lastStart: number | null = null;
  for (const line of lines) {
    const rest = line.replace(RANGE, (_, h1, m1, h2, m2) => {
      mark(Number(h1) * 60 + Number(m1), Number(h2) * 60 + Number(m2));
      count += 2;
      return ' ';
    });
    // Mit Spalte „Dauer“: Die Zeit in der Adresszeile und eine Zeile nur mit Zeit sind Dauern
    // und gehören zur letzten Uhrzeit davor (Ankunft bzw. Beginn der Pause).
    const plz = durations ? clean(rest).match(PLZ) : null;
    if (durations && (plz || /^\s*\d{1,2}:\d\d\s*$/.test(rest))) {
      // Vor der Straße kann noch eine Uhrzeit stehen, die Dauer ist die letzte Zeit vor der PLZ.
      const d = [...(plz ? clean(rest).slice(0, plz.index) : rest).matchAll(DURATION)].at(-1);
      if (d && lastStart !== null) {
        const len = Number(d[1]) * 60 + Number(d[2]);
        if (len > 0 && len < 1440) {
          mark(lastStart, (lastStart + len) % 1440);
          count++;
        }
        lastStart = null;
      }
      continue;
    }
    for (const m of rest.matchAll(CLOCK)) {
      const v = Number(m[1]) * 60 + Number(m[2]);
      mark(v, v);
      lastStart = v;
      count++;
    }
  }
  if (count < 2) return null;
  // Längste zusammenhängende Lücke auf der Uhr suchen (über Mitternacht hinweg).
  let best = 0, bestEnd = -1, run = 0;
  for (let i = 0; i < 2880; i++) {
    if (covered[i % 1440]) run = 0;
    else if (++run > best) {
      best = Math.min(run, 1440);
      bestEnd = i % 1440;
    }
  }
  if (best === 0 || best >= 1440) return null;
  const start = (bestEnd + 1) % 1440;
  const end = (bestEnd - best + 1440) % 1440;
  const minutes = (end - start + 1440) % 1440;
  if (minutes === 0) return null;
  const hm = (v: number) => String(Math.floor(v / 60)).padStart(2, '0') + ':' + String(v % 60).padStart(2, '0');
  return { start: hm(start), end: hm(end), minutes };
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
  if (!hasDurationColumn(lines)) return [];
  return lines.flatMap((line, i) => {
    const name = lines[i - 1]?.match(CUSTOMER)?.[1];
    // Mit einem Paragrafen steht dort eine Tätigkeit, kein Name.
    if (!name || /§/.test(name)) return [];
    const addr = addressFrom(line, lines[i - 1], lines[i + 1], lines[i + 2]);
    return addr && hasStreet(addr) ? [{ addr, name }] : [];
  });
}

export function parse(lines: string[]): PlanDay[] {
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
    if (addr && cur.stops[cur.stops.length - 1] !== addr) cur.stops.push(addr);
  });
  out.forEach((d, i) => {
    d.shift = shiftFrom(dayLines[i], durations);
    d.gt8 = !!d.shift && d.shift.minutes > 8 * 60;
  });
  return out;
}
