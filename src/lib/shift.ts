// Ermittelt die Dienstzeit eines Tages aus den Textzeilen eines Dienstplans.
import type { Shift } from './types';

const DAY = 1440;
const TIME = '([01]?\\d|2[0-3]):([0-5]\\d)';
const RANGE = new RegExp(`(?<![\\d:.])${TIME}\\s*(?:-|–|bis)\\s*${TIME}(?![\\d:])`, 'g');
const CLOCK = new RegExp(`(?<![\\d:.])${TIME}(?![\\d:])`, 'g');

/** Vorschlag für „> 8 Std“: nach der Abwesenheit mit Fahrzeit, vor dem Berechnen nur nach der Dienstzeit. */
export const isLong = (d: { shift?: Shift | null; away?: number }) => !!d.shift && (d.away ?? d.shift.minutes) > 8 * 60;

type Interval = [from: number, to: number];
const minutes = (h: string, m: string) => Number(h) * 60 + Number(m);
const hm = (v: number) => String(Math.floor(v / 60)).padStart(2, '0') + ':' + String(v % 60).padStart(2, '0');

/**
 * Legt alle Zeiten auf eine 24-Stunden-Uhr. Die längste Lücke dazwischen ist die dienstfreie Zeit,
 * der Rest ist der Dienst. So klappt es unabhängig von der Reihenfolge und auch über Mitternacht.
 */
function span(intervals: Interval[]): Shift | null {
  const covered = new Array<boolean>(DAY).fill(false);
  for (const [a, b] of intervals) {
    for (let m = a; ; m = (m + 1) % DAY) {
      covered[m] = true;
      if (m === b) break;
    }
  }
  let best = 0, bestEnd = -1, run = 0;
  for (let i = 0; i < 2 * DAY; i++) {
    if (covered[i % DAY]) run = 0;
    else if (++run > best) {
      best = Math.min(run, DAY);
      bestEnd = i % DAY;
    }
  }
  if (best === 0 || best >= DAY) return null;
  const start = (bestEnd + 1) % DAY;
  const end = (bestEnd - best + DAY) % DAY;
  const length = (end - start + DAY) % DAY;
  return length ? { start: hm(start), end: hm(end), minutes: length } : null;
}

/** Dienstzeit aus allen Uhrzeiten und Zeitspannen eines Tages. */
export function shiftFrom(lines: string[]): Shift | null {
  const found: Interval[] = [];
  for (const line of lines) {
    const rest = line.replace(RANGE, (_, h1, m1, h2, m2) => {
      found.push([minutes(h1, m1), minutes(h2, m2)]);
      return ' ';
    });
    for (const [, h, m] of rest.matchAll(CLOCK)) found.push([minutes(h, m), minutes(h, m)]);
  }
  return span(found);
}

// Zeile eines Eintrags: Position und Uhrzeit. Position 0 sind Pausen und Vermerke wie Urlaub oder Bereitschaft.
const ENTRY = /^(\d{1,2})\s+\D*.*\d:\d\d/;
// Die Dauer steht vor der PLZ oder allein in der Zeile danach.
const DURATION = /(?<![\d:.])(\d{1,2}):([0-5]\d)(?:\s+\d{5}\s+[A-ZÄÖÜ].*|\s*)$/;
const ONLY_TIME = /^\s*\d{1,2}:\d\d\s*$/;
const HAS_PLZ = /\s\d{5}\s+[A-ZÄÖÜ]/;

/**
 * Dienstzeit für Pläne mit einer Spalte „Dauer“: vom Beginn des ersten bis zum Ende des letzten Auftrags.
 * Die Dauer enthält keine Pause. Fällt eine Pause in einen Auftrag, endet er entsprechend später.
 */
export function shiftFromJobs(lines: string[]): Shift | null {
  const jobs: { start: number; length: number }[] = [];
  const breaks: { start: number; length: number }[] = [];
  let open: { list: typeof jobs | null; start: number } | null = null;
  for (const line of lines) {
    const d = open && (ONLY_TIME.test(line) || HAS_PLZ.test(line)) ? line.match(DURATION) : null;
    if (open && d) {
      open.list?.push({ start: open.start, length: minutes(d[1], d[2]) });
      open = null;
      continue;
    }
    const e = line.match(ENTRY);
    if (!e) continue;
    // Vor der Ankunft kann eine Zeitspanne wie „08:00-17:00“ stehen. Die Ankunft ist die letzte Uhrzeit.
    const t = [...line.replace(RANGE, ' ').matchAll(CLOCK)].at(-1);
    if (t) open = { list: e[1] !== '0' ? jobs : /pause/i.test(line) ? breaks : null, start: minutes(t[1], t[2]) };
  }
  return span(
    jobs.filter((j) => j.length > 0 && j.length < DAY).map((j): Interval => {
      const inside = breaks.filter((b) => b.start >= j.start && b.start < j.start + j.length);
      const length = j.length + inside.reduce((sum, b) => sum + b.length, 0);
      return [j.start, (j.start + length) % DAY];
    }),
  );
}
