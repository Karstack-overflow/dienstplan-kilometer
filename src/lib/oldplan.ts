// Älteres Layout des Tourenplans: Wochentage ohne Datum, Ankunft und Dauer in einer Zeile, keine Pausen.
// Die Zeilen werden in das neuere Layout übersetzt, damit der Rest der Erkennung gleich bleibt.

const HEAD = /^Dienstplan\s+(\d\d)\.(\d\d)\.(\d{4})\s*[-–]\s*\d\d\.\d\d\.\d{4}/;
const WEEKDAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const DAY = /^(Mo|Di|Mi|Do|Fr|Sa|So)(?:\s+(.*))?$/;
// Auftragsnummer, Name, Ankunft, Dauer, Telefon
const JOB = /^(\d{5,}\s.+\s(\d\d:\d\d))\s+(\d\d:\d\d)(?!\S)(.*)$/;
const PLZ = /\s(?=\d{5}\s+[A-ZÄÖÜ][^\d]*$)/;

export function modernize(lines: string[]): string[] {
  const from = lines.map((l) => l.match(HEAD)).find(Boolean);
  if (!from) return lines;
  const start = Date.UTC(Number(from[3]), Number(from[2]) - 1, Number(from[1]));
  const first = (new Date(start).getUTCDay() + 6) % 7;
  const out = ['Dauer'];
  let day = -1, pos = 0;
  let arrival = '', duration = '';
  for (let line of lines) {
    const m = line.match(DAY);
    // Wochentage kommen der Reihe nach, „Mo“ im Fließtext ist kein neuer Tag.
    const offset = m ? (WEEKDAYS.indexOf(m[1]) - first + 7) % 7 : -1;
    if (m && offset > day) {
      day = offset;
      pos = 0;
      duration = '';
      const [y, mo, d] = new Date(start + day * 864e5).toISOString().slice(0, 10).split('-');
      out.push(`${m[1]} ${d}.${mo}.${y}`);
      line = m[2] ?? '';
    }
    if (day < 0) continue;
    const job = line.match(JOB);
    if (job) {
      out.push(`${++pos} ${job[1]}${job[4]}`);
      [, , arrival, duration] = job;
    } else if (duration && PLZ.test(line)) {
      out.push(line.replace(PLZ, ` ${duration} `));
      // Über 6 Stunden ist eine Pause vorgeschrieben. Das neuere Layout nennt sie, dieses nicht. Die Lage im Auftrag ist egal.
      if (duration > '06:00') out.push(`0 Pause ${arrival}`, '00:30');
      duration = '';
    } else if (line) out.push(line);
  }
  return out;
}
