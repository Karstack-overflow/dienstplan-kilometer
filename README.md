# Dienstplan-Kilometer

Liest einen Dienstplan als PDF ein, berechnet die gefahrenen Kilometer pro Tag und erstellt Berichte für Kilometergeld und Verpflegungspauschale. Die App läuft im Browser, auch offline und als App-Symbol auf dem iPhone.

## Funktionen

- **Dienstplan einlesen:** Tage, Einsatzorte und Dienstzeiten werden aus dem PDF erkannt. Einsatzorte ohne Straße sind rot markiert.
- **„> 8 Std“ automatisch:** Aus den Uhrzeiten im Dienstplan wird die Dienstzeit ermittelt und der Haken vorgeschlagen. Hat der Plan eine Spalte „Dauer“ (Ankunft plus Dauer, Pausen mit eigener Dauerzeile), wird sie berücksichtigt.
- **Wohnadresse und Start/Ende pro Woche:** In den Einstellungen reicht die Wohnadresse (Haken „Fahrten enden wieder hier“); eine andere Endadresse ist möglich. Beim Einlesen zeigt eine Zeile Start und Ende, über „ändern“ lassen sie sich für einzelne Wochen anpassen. Gespeicherte Wochen behalten ihre Adressen, auch nach einem Umzug.
- **Wochenreport** mit allen Teilstrecken, Kilometergeld, Verpflegung und **Karte** der Tagesroute.
- **Verlauf** mit Jahresdiagramm, Monatsübersicht und Beträgen.
- **Export:** Wochen-, Monats- und Jahresbericht als PDF, alle Fahrten eines Jahres als CSV für Excel oder Numbers.
- **Pauschalen mit Gültigkeitszeitraum** (voreingestellt 0,30 € je km und 14 € je Tag über 8 Std). Ändern sich die Sätze, legst du einen neuen Zeitraum „ab“ an; jeder Fahrtag wird mit dem Satz seines Datums berechnet.
- **Autokosten pro km** (Reiter **Auto**): Abschreibung, Versicherung, Steuer, Sprit und Wartung ergeben Vollkosten, Fix- und variable Kosten pro km. Die dienstlichen Kilometer kommen aus dem Verlauf (aufs Jahr hochgerechnet oder nur die erfassten) oder aus einer eigenen Angabe. Die Erstattung nutzt die Pauschalen der jeweiligen Tage. Das Ergebnis zeigt, ob die Erstattung die Kosten der Dienstfahrten deckt. Dazu gibt es Diagramme, eine Tabelle und einen PDF-Export.
- **Datensicherung** als JSON-Datei, Import führt Daten zusammen.

## Bedienung

1. Unter **Einstellungen** die Wohnadresse eintragen. Für eine einzelne Woche lassen sich Start und Ende im Reiter **Woche** über „ändern“ anpassen; gespeicherte Wochen öffnest du dafür im **Verlauf**.
2. Unter **Woche** den Dienstplan wählen, Einsatzorte und „> 8 Std“ prüfen und **Kilometer berechnen** tippen.
3. Unter **Verlauf** Berichte erstellen. Eine Woche erneut zu berechnen ersetzt den bisherigen Eintrag.
4. Unter **Auto** einmal die Fahrzeugdaten eintragen, um die tatsächlichen Kosten pro km mit der Erstattung zu vergleichen.

Verlauf und Einstellungen liegen nur in diesem Browser. Safari kann solche Daten löschen, wenn eine Website länger nicht genutzt wurde. Exportiere deshalb regelmäßig eine Sicherung.

**iPhone:** Die App einmal online in Safari öffnen, dann „Teilen“ → „Zum Home-Bildschirm“. Offline lassen sich Dienstpläne einlesen und Berichte aus gespeicherten Daten erstellen; neue Strecken und die Karte brauchen Internet.

## Daten und Dienste

Der Dienstplan wird nur auf dem Gerät gelesen. Für die Strecken sendet die App Adressen an Nominatim und Koordinaten an OSRM (beide OpenStreetMap), die Karte lädt Kartenbilder von tile.openstreetmap.org. Gespeichert wird in IndexedDB; Daten der früheren Version aus localStorage werden beim ersten Start übernommen.

## Entwicklung

Svelte 5, TypeScript und Vite. Node.js 22.13 oder neuer.

```
npm install
npm run dev      # Entwicklungsserver
npm test         # Tests (Vitest)
npm run check    # Typprüfung
npm run build    # fertige App in dist/
```

| Ordner | Inhalt |
|---|---|
| `src/lib/parser.ts` | Erkennung von Tagen, Adressen und Dienstzeiten |
| `src/lib/routing.ts` | Adresssuche und Streckenberechnung |
| `src/lib/db.ts` | Speicherung in IndexedDB und Übernahme alter Daten |
| `src/lib/stats.ts`, `reports.ts`, `csv.ts` | Auswertungen, PDFs und CSV |
| `src/lib/carcost.ts` | Autokosten pro km |
| `src/lib/state.svelte.ts` | Zustand der App und Aktionen |
| `src/components/` | Oberfläche |
| `tests/` | Tests |

Wird ein Dienstplan nicht richtig erkannt, ergänze am besten einen Test in `tests/parser.test.ts` mit der betroffenen Zeile (mit erfundenem Namen und erfundener Adresse).

## Veröffentlichung

Der Workflow `.github/workflows/pages.yml` prüft jeden Pull Request und veröffentlicht `main` auf GitHub Pages. Dafür muss in den Repository-Einstellungen unter **Pages → Build and deployment → Source** „GitHub Actions“ ausgewählt sein.
