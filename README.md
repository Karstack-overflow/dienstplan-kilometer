# Dienstplan-Kilometer

Liest einen Dienstplan als PDF ein, berechnet die gefahrenen Kilometer pro Tag und erstellt Berichte für Kilometergeld und Verpflegungspauschale. Dazu rechnet die App aus, was das eigene Auto pro Kilometer wirklich kostet.

**App öffnen:** https://karstack-overflow.github.io/dienstplan-kilometer/

Die App läuft im Browser, auch offline und als App-Symbol auf dem Handy. Es gibt kein Konto und keinen eigenen Server.

## Funktionen

**Dienstplan und Strecken**
- **Dienstplan einlesen:** Tage, Einsatzorte und Dienstzeiten werden aus dem PDF erkannt. Einsatzorte ohne Straße sind rot markiert und lassen sich korrigieren.
- **Adressbuch:** Verschiedene Schreibweisen derselben Adresse („Hauptstr. 2“, „Hauptstraße 2“) werden zusammengefasst und mit OpenStreetMap abgeglichen, die amtliche Schreibweise wird übernommen. Kundennamen kommen aus dem Dienstplan, wenn an der Adresse nur ein Kunde steht. Adressen und Namen lassen sich bearbeiten; neue Pläne nutzen die Korrektur.
- **„> 8 Std“ automatisch:** Aus den Uhrzeiten im Dienstplan wird die Dienstzeit ermittelt und der Haken vorgeschlagen. Eine Spalte „Dauer“ (Ankunft plus Dauer, Pausen mit eigener Dauerzeile) wird berücksichtigt.
- **Wohnadresse, Start und Ende pro Woche:** In den Einstellungen reicht die Wohnadresse mit dem Haken „Fahrten enden wieder hier“. Für einzelne Wochen lassen sich Start und Ende über „ändern“ anpassen. Gespeicherte Wochen behalten ihre Adressen, auch nach einem Umzug.
- **Dienstsitz:** Ist ein Dienstsitz mit einem oder mehreren Standorten eingetragen, zählt der Weg von und zur Wohnung 0 km. Für Tage nur am Dienstsitz wird keine Verpflegung berechnet, je Standort umstellbar. Eine eigene Tabelle zählt die Hinfahrten von zu Hause je Standort für die Steuererklärung, auch als PDF.
- **Wochenreport** mit allen Teilstrecken, Kilometergeld, Verpflegung und einer **Karte** der Tagesroute.

**Auswertung**
- **Verlauf** mit Jahresdiagramm, Monatsübersicht und Beträgen.
- **Pauschalen mit Gültigkeitszeitraum:** Voreingestellt sind 0,30 € je km und 14 € je Tag über 8 Stunden. Ändern sich die Sätze, legst du einen neuen Zeitraum „ab“ an. Jeder Fahrtag wird mit dem Satz seines Datums berechnet.
- **Export:** Wochen-, Monats- und Jahresbericht als PDF, alle Fahrten eines Jahres als CSV für Excel oder Numbers.

**Autokosten**
- **Kosten pro km** im Reiter **Auto**: Abschreibung, Versicherung, Steuer, Sprit und Wartung ergeben die Vollkosten, aufgeteilt in fixe und variable Kosten.
- **Vergleich mit der Erstattung:** Die dienstlichen Kilometer kommen aus dem Verlauf, aufs Jahr hochgerechnet oder nur die erfassten. Alternativ trägst du sie selbst ein. Das Ergebnis zeigt, ob die Erstattung die Kosten der Dienstfahrten deckt.
- Kennzahlen, Diagramme, eine Tabelle nach dienstlich und privat sowie ein PDF-Export.

**Daten**
- **Datensicherung** als JSON-Datei, mit Verlauf, Einstellungen, Adressbuch und Autokosten. Der Import führt die Daten zusammen.

## Bedienung

1. Unter **Einstellungen** die Wohnadresse eintragen und die Pauschalen prüfen.
2. Unter **Woche** den Dienstplan wählen, Einsatzorte und „> 8 Std“ prüfen und **Kilometer berechnen** tippen. Die Woche landet im Verlauf.
3. Unter **Verlauf** Monats- und Jahresberichte erstellen. Gespeicherte Wochen lassen sich dort öffnen, mit einem neuen PDF aktualisieren oder löschen.
4. Unter **Auto** einmal die Fahrzeugdaten eintragen.

**Auf dem iPhone:** Die App einmal online in Safari öffnen, dann „Teilen“ → „Zum Home-Bildschirm“. Offline lassen sich Dienstpläne einlesen und Berichte aus gespeicherten Daten erstellen. Neue Strecken und die Karte brauchen Internet.

> **Regelmäßig sichern:** Alle Daten liegen nur in diesem Browser auf diesem Gerät. Safari kann sie löschen, wenn die Website länger nicht genutzt wurde. Exportiere deshalb regelmäßig eine Sicherung unter **Einstellungen → Datensicherung**.

## Datenschutz

- Der Dienstplan wird nur auf dem Gerät gelesen und nirgends hochgeladen. Auch Kundennamen bleiben dort.
- Für die Strecken sendet die App Adressen an [Nominatim](https://nominatim.org/) und Koordinaten an [OSRM](https://project-osrm.org/), beide aus dem OpenStreetMap-Umfeld. Die Karte lädt Kartenbilder von tile.openstreetmap.org. Ergebnisse werden zwischengespeichert, damit dieselbe Strecke nur einmal angefragt wird.
- Gespeichert wird in IndexedDB im Browser. Daten der früheren Version aus localStorage werden beim ersten Start übernommen.

## Hinweis

Die Beträge werden mit den Sätzen aus den Einstellungen berechnet. Welche Sätze für dich gelten, etwa bei Dienstreise oder Entfernungspauschale, hängt von deiner Situation ab. Stimme dich im Zweifel mit Arbeitgeber, Lohnsteuerhilfe oder Steuerberatung ab.

## Entwicklung

Svelte 5, TypeScript und Vite. Gebraucht wird Node.js 22.13 oder neuer.

```bash
npm install
npm run dev      # Entwicklungsserver
npm test         # Tests (Vitest)
npm run check    # Typprüfung (svelte-check)
npm run build    # fertige App in dist/
```

| Datei oder Ordner | Inhalt |
|---|---|
| `src/lib/pdftext.ts`, `parser.ts` | Text aus dem PDF lesen; Tage, Adressen und Dienstzeiten erkennen |
| `src/lib/address.ts` | Adressbuch: Schreibweisen, Korrekturen und Namen |
| `src/lib/routing.ts`, `week.ts` | Adresssuche, Streckenberechnung und Wochenreport |
| `src/lib/rates.ts`, `stats.ts` | Pauschalen mit Zeitraum, Auswertungen pro Tag, Monat und Jahr |
| `src/lib/reports.ts`, `csv.ts` | PDF-Berichte und CSV-Export |
| `src/lib/commute.ts` | Fahrten zum Dienstsitz für die Steuer |
| `src/lib/carcost.ts` | Autokosten pro km |
| `src/lib/db.ts`, `backup.ts` | Speicherung in IndexedDB, Datensicherung, Übernahme alter Daten |
| `src/lib/state.svelte.ts` | Zustand der App und Aktionen |
| `src/components/` | Oberfläche, je Reiter eine Komponente |
| `tests/` | Tests |

Wird ein Dienstplan nicht richtig erkannt, ergänze am besten einen Test in `tests/parser.test.ts` mit den betroffenen Zeilen. Verwende dabei erfundene Namen und Adressen, keine echten Daten.

## Veröffentlichung

Der Workflow `.github/workflows/pages.yml` prüft jeden Pull Request (Typprüfung, Tests, Build) und veröffentlicht `main` auf GitHub Pages. Dafür muss in den Repository-Einstellungen unter **Pages → Build and deployment → Source** „GitHub Actions“ ausgewählt sein.
