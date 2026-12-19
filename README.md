# Dienstplan-Kilometer

Der Rechner liest einen Dienstplan als PDF im Browser ein. Prüfe die Einsatzorte, trage Start und Ziel ein und markiere die Tage mit mehr als acht Stunden. „Kilometer berechnen“ erstellt den Wochenreport und speichert die Woche im Verlauf. Wenn du eine Woche erneut berechnest, ersetzt sie den bisherigen Eintrag.

Einsatzorte, bei denen keine Straße erkannt wurde, sind rot markiert. Ohne Straße rechnet die Route nur bis zur Ortsmitte, daher solltest du sie vor der Berechnung ergänzen.

Der Wochenreport und die Liste der gespeicherten Wochen zeigen die Anzahl der markierten Fahrtage. Die Monatsübersicht ordnet jeden Fahrtag seinem Kalenderdatum zu. Beide Berichte lassen sich als PDF teilen oder herunterladen.

## Datensicherung

Verlauf, Adressbuch und Start/Ende liegen nur im Browser. Safari kann diese Daten löschen, wenn eine Website länger nicht genutzt wurde. Exportiere deshalb regelmäßig unter „Datensicherung“ eine JSON-Datei, z. B. in die Dateien-App. Beim Import werden die Daten zusammengeführt. Gleiche Wochen werden durch die Sicherung ersetzt.

## Lokal starten

Öffne im Projektordner ein Terminal, führe `python -m http.server 3000 --bind 127.0.0.1` aus und rufe `http://127.0.0.1:3000/` im Browser auf.

## Auf dem iPhone und offline

Öffne die App einmal mit Internetverbindung in Safari und warte auf „App ist für den Offline-Start bereit.“ Über „Teilen“ und „Zum Home-Bildschirm“ erhältst du das App-Symbol. Öffne auch die App vom Home-Bildschirm aus einmal online, damit sie ihre Dateien für den Offline-Start speichern kann.

Offline kannst du Dienstpläne einlesen und PDF-Berichte aus gespeicherten Fahrtagen erstellen. Neue Adress- und Routenabfragen benötigen eine Internetverbindung.

## Daten und Dienste

PDF.js liest den Dienstplan lokal aus. PDF.js 3.11.174 und jsPDF 2.5.1 liegen im Ordner `vendor/` (aus den npm-Paketen `pdfjs-dist` und `jspdf`), die Seite lädt keine Skripte von fremden Servern. Für die Streckenberechnung sendet sie Adressen an Nominatim und Koordinaten an OSRM. Einstellungen, Adressbuch, Verlauf und zwischengespeicherte Ergebnisse liegen im jeweiligen Browser. Die Berichte verwenden die gespeicherten Tageswerte.

## Tests

Die Erkennung der Einsatzorte steht in `parser.js` und hat Tests in `test/`. Sie laufen mit Node.js 18 oder neuer:

```
npm test
```

Wenn ein Dienstplan nicht richtig erkannt wird, ergänze am besten einen Test mit der betroffenen Zeile (mit erfundenem Namen und erfundener Adresse).
