# Release Notes – LifeguardClock v1.4.5

## Gemeinde-Bericht im Dashboard + chronologische Editor-Tabelle

---

Dieses Release bringt einen vorzeigbaren Stunden-Bericht für die Gemeinde ins Dashboard und
sorgt für eine durchgehend chronologische Tabellenansicht im Editor. Keine
Konfigurationsänderung nötig.

## Was neu ist

### 1) Dashboard: Gemeinde-Bericht

Neuer Tab **„Gemeinde"** im Dashboard. Er listet für einen frei wählbaren **Von/Bis-Zeitraum**
die **beteiligten Personen** mit ihren **Wachstunden** und **Sanitätsstunden** auf, je Person
eine **Summe**, und unten eine **Gesamtsumme** über alle Personen.

- Nur Personen mit Wach-/Sani-Stunden im Zeitraum; alphabetisch sortiert.
- Stunden als **Dezimalstunden** (z. B. „12,50 h").
- **Von/Bis-Datumsfelder**, vorbelegt mit dem geladenen Zeitraum; Überschrift zeigt den
  abgedeckten Zeitraum.
- **Druckbare Tabelle** mit „🖨 Drucken / Als PDF" (über den Browser-Druckdialog „Als PDF
  speichern" – ohne zusätzliche Software) und **CSV-Download** (deutsches Excel-Format,
  `;`-Trenner, Komma-Dezimal).

Intern: neue reine Funktionen `gemeindeReport` und `fmtHoursDec` (mit Tests).

### 2) Editor: Tabellenansicht immer chronologisch

Die Tabellenansicht im Editor zeigt die Einträge jetzt durchgehend **aufsteigend nach
Stempelzeit** (älteste oben) – **auch direkt nach dem Laden**, nicht erst nach der ersten
Bearbeitung. Reine **Anzeige-Sortierung**: die gespeicherten Daten bleiben unverändert, und
Bearbeiten/Speichern (über die Eintrags-ID) ist unberührt. Neue reine Funktion
`sortByTimestamp`.

## Service Worker

`CACHE_NAME` wird automatisch aus `APP_VERSION` abgeleitet: `lgc-shell-v1.4.5`. Beim
nächsten Laden aktualisiert sich die PWA (ggf. zweimal neu laden, bis der neue Service
Worker greift).

## Update / Migration

- Keine Konfigurationsänderung nötig.
- Betrifft **Dashboard** (neuer Bericht) und **Editor** (Tabellensortierung); Stempeluhr
  unverändert.

## Bekannte Einschränkungen

- Der Gemeinde-Bericht zeigt nur Wach- und Sanitätsstunden (keine weiteren Tätigkeiten);
  das „Als PDF" läuft über den Druckdialog des Browsers.
- Die Sortier-/Render-Pfade von Dashboard und Editor sind DOM-gebunden und durch die
  Headless-Tests nicht direkt abgedeckt (die zugrunde liegenden reinen Funktionen schon);
  verifiziert per Code-Review + Regressionslauf.
