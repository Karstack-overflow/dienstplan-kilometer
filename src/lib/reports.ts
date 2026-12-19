// PDF-Berichte: Woche, Monat und Jahr. Standardschrift Helvetica, daher „EUR“ statt „€“ und „–“ statt Pfeilen.
import { jsPDF } from 'jspdf';
import { autoTable, type UserOptions } from 'jspdf-autotable';
import { fmtEurPlain, fmtKm, isoToDe, longDaysLabel, monthName, MONTHS_SHORT, shortAddr } from './format';
import type { ReportRow, Settings } from './types';
import { byMonth, totals, type DayRow } from './stats';
import { periodsFor } from './rates';

/** „0,30 EUR je km, 14,00 EUR Verpflegung“ – bei mehreren Zeiträumen mit „bis“ und „ab“. */
function ratesText(s: Settings, rows: DayRow[]): string {
  const ps = periodsFor(s.rates, rows.map((r) => r.iso));
  const one = (p: (typeof ps)[number]['rate']) => `${fmtEurPlain(p.kmRate)} je km, ${fmtEurPlain(p.mealAllowance)} Verpflegung je Tag über 8 Std`;
  if (ps.length <= 1) return 'Sätze: ' + one(ps[0]?.rate ?? s.rates[0]) + '.';
  return 'Sätze: ' + ps.map((p, i) => (i === 0 ? `bis ${isoToDe(p.until)}` : `ab ${isoToDe(p.rate.from)}`) + ' ' + one(p.rate)).join('; ') + '.';
}

const ACC: [number, number, number] = [11, 107, 92];
const SUB: [number, number, number] = [238, 243, 242];

function newDoc(title: string, subtitle: string) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  doc.setProperties({ title: title + ' – ' + subtitle });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(title, 15, 20);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.text(subtitle, 15, 27);
  return doc;
}

// Ausrichtung der Spalten auch für Kopf- und Summenzeile übernehmen.
const alignAll: NonNullable<UserOptions['didParseCell']> = (d) => {
  if (d.section === 'body') return;
  const cs = d.table.styles.columnStyles[d.column.index];
  if (cs?.halign) d.cell.styles.halign = cs.halign;
};

const tableBase = (startY: number): UserOptions => ({
  didParseCell: alignAll,
  startY,
  margin: { left: 15, right: 15, bottom: 18 },
  theme: 'plain',
  styles: { font: 'helvetica', fontSize: 9.5, cellPadding: 1.6, lineColor: [207, 216, 214], lineWidth: { bottom: 0.2 } },
  headStyles: { fontStyle: 'bold', textColor: 255, fillColor: ACC },
  footStyles: { fontStyle: 'bold', fillColor: SUB },
});

function footer(doc: jsPDF, s: Settings, rows: DayRow[]) {
  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) {
    doc.setPage(i);
    doc.setFontSize(7.5);
    doc.setTextColor(93, 107, 112);
    doc.text(
      `Strecken nach OpenStreetMap-Routing (schnellste Route mit dem Auto). ${ratesText(s, rows)} ` +
        `Erstellt am ${new Date().toLocaleDateString('de-DE')}.`,
      15,
      287,
      { maxWidth: 160 },
    );
    doc.text(`Seite ${i} von ${n}`, 195, 287, { align: 'right' });
  }
  doc.setTextColor(0);
}

function summary(doc: jsPDF, y: number, t: ReturnType<typeof totals>) {
  autoTable(doc, {
    ...tableBase(y),
    tableWidth: 95,
    margin: { left: 100, right: 15 },
    head: [['Zusammenfassung', '']],
    body: [
      ['Gefahrene Kilometer', fmtKm(t.km) + ' km'],
      ['Fahrtage', String(t.days)],
      ['Kilometergeld', fmtEurPlain(t.kmMoney)],
      ['Verpflegung (' + longDaysLabel(t.long) + ')', fmtEurPlain(t.meal)],
    ],
    foot: [['Summe', fmtEurPlain(t.sum)]],
    columnStyles: { 1: { halign: 'right' } },
  });
}

const lastY = (doc: jsPDF) => (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;

export function weekPdf(title: string, rows: ReportRow[], days: DayRow[], start: string, end: string, s: Settings): Blob {
  const doc = newDoc('Wochenreport Kilometer', title);
  doc.setFontSize(9);
  doc.text(doc.splitTextToSize(`Start: ${start}   Ende: ${end}`, 180), 15, 34);
  autoTable(doc, {
    ...tableBase(40),
    head: [['Tag', 'Von', 'Nach', 'km']],
    body: rows
      .filter((r) => r.t !== 'tot')
      .map((r) => [r.day, r.from, r.to, fmtKm(r.km)]),
    columnStyles: { 0: { cellWidth: 28 }, 3: { halign: 'right', cellWidth: 20 } },
    didParseCell: (d) => {
      alignAll(d);
      if (d.section !== 'body') return;
      const r = rows.filter((x) => x.t !== 'tot')[d.row.index];
      if (r.t === 'sub') {
        d.cell.styles.fontStyle = 'bold';
        d.cell.styles.fillColor = SUB;
      }
    },
  });
  summary(doc, lastY(doc) + 8, totals(days));
  footer(doc, s, days);
  return doc.output('blob');
}

export function monthPdf(key: string, rows: DayRow[], s: Settings): Blob {
  const doc = newDoc('Monatsreport Kilometer', monthName(key));
  const t = totals(rows);
  autoTable(doc, {
    ...tableBase(34),
    head: [['Datum', 'Route', 'km', '> 8 Std', 'Kilometergeld', 'Verpflegung']],
    body: rows.map((r) => [
      isoToDe(r.iso),
      r.route.slice(1, -1).map(shortAddr).join(' – '),
      fmtKm(r.km),
      r.gt8 ? 'Ja' : '',
      fmtEurPlain(r.kmMoney),
      r.meal ? fmtEurPlain(r.meal) : '',
    ]),
    foot: [['Summe', '', fmtKm(t.km), String(t.long), fmtEurPlain(t.kmMoney), fmtEurPlain(t.meal)]],
    columnStyles: {
      0: { cellWidth: 22 },
      2: { halign: 'right', cellWidth: 18 },
      3: { halign: 'center', cellWidth: 16 },
      4: { halign: 'right', cellWidth: 26 },
      5: { halign: 'right', cellWidth: 24 },
    },
  });
  summary(doc, lastY(doc) + 8, t);
  footer(doc, s, rows);
  return doc.output('blob');
}

export function yearPdf(year: string, rows: DayRow[], s: Settings): Blob {
  const doc = newDoc('Jahresübersicht Kilometer', year);
  const months = byMonth(rows);
  const t = totals(rows);
  const body = MONTHS_SHORT.flatMap((_, i) => {
    const m = months[`${year}-${String(i + 1).padStart(2, '0')}`];
    if (!m) return [];
    return [[monthName(m.key), fmtKm(m.km), String(m.days), String(m.long), fmtEurPlain(m.kmMoney), fmtEurPlain(m.meal), fmtEurPlain(m.sum)]];
  });
  autoTable(doc, {
    ...tableBase(34),
    head: [['Monat', 'km', 'Fahrtage', '> 8 Std', 'Kilometergeld', 'Verpflegung', 'Summe']],
    body,
    foot: [['Jahr ' + year, fmtKm(t.km), String(t.days), String(t.long), fmtEurPlain(t.kmMoney), fmtEurPlain(t.meal), fmtEurPlain(t.sum)]],
    columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right' }, 3: { halign: 'right' }, 4: { halign: 'right' }, 5: { halign: 'right' }, 6: { halign: 'right' } },
  });
  doc.setFontSize(8.5);
  doc.setTextColor(93, 107, 112);
  doc.text(
    doc.splitTextToSize(
      'Hinweis: Die Beträge sind mit den Sätzen aus den Einstellungen berechnet. Welche Sätze für dich gelten ' +
        '(z. B. Dienstreise oder Entfernungspauschale), hängt von deiner Situation ab. Bitte im Zweifel mit Arbeitgeber, ' +
        'Lohnsteuerhilfe oder Steuerberatung abstimmen.',
      180,
    ),
    15,
    lastY(doc) + 8,
  );
  doc.setTextColor(0);
  footer(doc, s, rows);
  return doc.output('blob');
}
