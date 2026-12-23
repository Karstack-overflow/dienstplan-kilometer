# Dienstplan-Kilometer

Liest Dienstpläne als PDF, berechnet die gefahrenen Kilometer und erstellt Berichte für Kilometergeld und Verpflegungspauschale.

**[App öffnen](https://karstack-overflow.github.io/dienstplan-kilometer/)** · läuft im Browser, am PC und am Handy, ohne Konto

![Wochenbericht, Verlauf und Fahrten zum Dienstsitz mit erfundenen Beispieldaten](docs/screenshot.png)

## Funktionen

- **Dienstplan einlesen:** erkennt Tage, Einsatzorte, Kundennamen und Dienstzeiten. Mehrere PDFs auf einmal gehen auch.
- **Über 8 Stunden:** Dienstzeit plus Hin- und Rückfahrt, als Vorschlag zum Ändern.
- **Strecken berechnen:** Tagesrouten ab der Wohnadresse, mit Karte.
- **Adressbuch:** gleicht Schreibweisen mit OpenStreetMap ab. Adressen und Namen lassen sich ändern.
- **Dienstsitz:** Der Arbeitsweg zählt 0 km. Die Hinfahrten werden für die Steuererklärung gezählt, auch bei mehreren Standorten.
- **Pauschalen:** Sätze mit Gültigkeitszeitraum. Jeder Tag wird mit dem Satz seines Datums berechnet.
- **Berichte:** Woche, Monat und Jahr als PDF, alle Fahrten als CSV für Excel.
- **Autokosten:** was das eigene Auto pro Kilometer kostet und ob die Erstattung das deckt.

## So geht's

1. **Einstellungen:** Wohnadresse und Dienstsitz eintragen, Pauschalen prüfen.
2. **Woche:** PDF wählen, Einsatzorte prüfen, **Kilometer berechnen**. Mehrere PDFs werden direkt berechnet und gespeichert.
3. **Verlauf:** Berichte erstellen, gespeicherte Wochen ansehen oder ändern.

Am iPhone in Safari „Teilen“ → „Zum Home-Bildschirm“ wählen, dann startet die Seite wie eine App. Neue Strecken und die Karte brauchen Internet, alles andere geht offline.

> **Regelmäßig sichern:** Die Daten liegen nur in diesem Browser und gehen verloren, wenn er sie löscht. Eine Sicherung gibt es unter **Einstellungen → Datensicherung**. So kommen die Daten auch auf ein anderes Gerät.

## Datenschutz

Dienstpläne und Kundennamen bleiben auf dem Gerät. Für die Strecken gehen nur Adressen an [Nominatim](https://nominatim.org/) und Koordinaten an [OSRM](https://project-osrm.org/). Die Kartenbilder kommen von OpenStreetMap.

Die App ersetzt keine Steuerberatung. Welche Sätze gelten, klärst du im Zweifel mit dem Arbeitgeber oder der Lohnsteuerhilfe.

## Entwicklung

Svelte 5, TypeScript und Vite, ab Node.js 22.13.

```bash
npm install
npm run dev      # Entwicklungsserver
npm test         # Tests
npm run check    # Typprüfung
npm run build    # fertige App in dist/
```

Die Logik liegt in `src/lib/`, die Oberfläche in `src/components/`. Jeder Pull Request wird geprüft, `main` geht automatisch auf GitHub Pages.

Wird ein Dienstplan nicht richtig erkannt, hilft ein Test in `tests/parser.test.ts`. Bitte nur mit erfundenen Namen und Adressen, nie mit echten Daten.
