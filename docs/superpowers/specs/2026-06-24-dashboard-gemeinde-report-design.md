# Design: Gemeinde-Bericht (Dashboard)

**Datum:** 2026-06-24
**Status:** Entwurf, vom Nutzer freigegeben (Brainstorming)
**Betroffene Dateien:** `dashboard-app.js`, `dashboard.html`, `tests/test_dashboard.html`

## Ziel

Ein neuer Dashboard-Tab **„Gemeinde"**, der für einen frei wählbaren Zeitraum die
**beteiligten Personen** mit ihren **Wachstunden** (logType `wachdienst`) und
**Sanitätsstunden** (logType `sanitaetsdienst`) auflistet, je Person eine **Summe**, und
unten eine **Gesamtsumme** über alle Personen. Gedacht als vorzeigbarer Bericht für die
Gemeinde — als druckbare Tabelle (inkl. „Als PDF speichern" über den Druckdialog) und als
CSV-Download.

Die drei bestehenden CSV-Exporte (`exp-all`, `exp-weeks`, `exp-persons` in
`dashboard-app.js:863-900`) bleiben unverändert; sie sind mit dem aktuellen Datenmodell
konsistent (geben pro Typ Minuten aus). Der Gemeinde-Bericht ist eine eigene, fokussierte
Ansicht.

## UX / Verhalten

- **Neuer Tab „Gemeinde"** (📋) in der Navigation, eingereiht analog zu den bestehenden
  Tabs (eigene `tab-panel` mit `*-empty`/`*-data`-Umschaltung in `renderAll`).
- **Von / Bis-Datumsfelder** (`<input type="date">`), vorbelegt mit dem frühesten bzw.
  spätesten geladenen Tag (`DB.days[0]` / `DB.days[DB.days.length-1]`). Eine Änderung
  rendert den Bericht neu.
- **Überschrift** mit abgedecktem Zeitraum, z. B. „Wach- und Sanitätsstunden ·
  01.01.2026 – 30.06.2026" (Datumsformat via vorhandenem `fmtDateShort`).
- **Tabelle** mit Spalten `Person | Wachstunden | Sanitätsstunden | Summe`:
  - Nur Personen mit `(Wachstunden + Sanitätsstunden) > 0` im Zeitraum.
  - **Alphabetisch** nach Name sortiert (`DB.persons` ist bereits alphabetisch).
  - Stunden als **Dezimalstunden** mit deutschem Komma und 2 Nachkommastellen, z. B.
    „12,50 h".
  - Letzte Zeile **„Gesamt"** summiert Wachstunden, Sanitätsstunden und Summe über alle
    angezeigten Personen.
- Zwei Aktionen: **„🖨 Drucken / Als PDF"** und **„↓ CSV herunterladen"**.

## Datenmodell

Der Bericht arbeitet auf dem bestehenden `DB.by[day][person][typ] = ms`. Keine Änderung an
`buildDB`.

### Reine, testbare Funktionen

- `gemeindeReport(by, vonDay, bisDay)` → `{ rows, totals }`
  - `by`: das `DB.by`-Objekt (`{ [day]: { [person]: { [typ]: ms } } }`).
  - `vonDay`, `bisDay`: `'YYYY-MM-DD'`-Strings (inklusive Grenzen).
  - Iteriert alle `day` in `by` mit `vonDay <= day <= bisDay` (lexikografischer
    ISO-Vergleich) und summiert je Person `wachMs += by[day][person]['wachdienst']` und
    `saniMs += by[day][person]['sanitaetsdienst']`.
  - `rows`: `[{ person, wachMs, saniMs, sumMs }]`, nur Einträge mit `sumMs > 0`,
    aufsteigend nach `person` (`localeCompare`). `sumMs = wachMs + saniMs`.
  - `totals`: `{ wachMs, saniMs, sumMs }` = Summe über alle `rows`.
  - Leere/ungültige Eingabe oder `vonDay > bisDay` → `{ rows: [], totals: { wachMs:0, saniMs:0, sumMs:0 } }`.
- `fmtHoursDec(ms)` → String: `ms / 3600000`, auf 2 Nachkommastellen gerundet
  (`toFixed(2)`), Punkt durch Komma ersetzt. Beispiele: `0 → "0,00"`, `5400000 → "1,50"`,
  `45000000 → "12,50"`. (Die Einheit „ h" wird beim Rendern angehängt, nicht in der
  CSV-Zelle.)

Ziel-logTypes als benannte Konstanten:
`const WACH = 'wachdienst';` und `const SANI = 'sanitaetsdienst';` — konsistent mit dem
übrigen Dashboard, das diese Keys bereits fest referenziert (z. B. `KNOWN_LABELS`,
`requiresAnwesenheit`-Fallback in `dashboard-app.js:73`).

Die **Spaltenüberschriften** sind fest „Wachstunden" und „Sanitätsstunden" (die Wortwahl
des Gemeinde-Berichts), unabhängig von den Typ-Labels in `T_INFO` (dort „Wachdienst" /
„Sanitätsdienst"). So heißt der Bericht durchgängig wie von der Gemeinde erwartet.

## Rendering, CSV & PDF

- **State:** `let gemeindeVon = null, gemeindeBis = null;` (gefüllt beim Datenladen mit
  `DB.days[0]` / letztem Tag, analog zur `tlDayIdx`-Initialisierung an den beiden
  Lade-Stellen).
- **`renderGemeinde()`** liest die beiden Datumsfelder (Fallback auf
  `gemeindeVon`/`gemeindeBis`), ruft `gemeindeReport(DB.by, von, bis)` und baut Überschrift
  + Tabelle. Bei leeren `rows` → freundlicher Hinweis. Eingebunden in `renderAll`
  (Tab-Liste um `'gemeinde'` erweitert + Aufruf von `renderGemeinde()`).
- **Datumsfeld-Listener:** `change` auf Von/Bis aktualisiert `gemeindeVon`/`gemeindeBis`
  und ruft `renderGemeinde()`.
- **CSV:** neuer Button-Listener nutzt das bestehende `csvDL`/`csvCell`
  (`dashboard-app.js:848-861`). Header `['Person', 'Wachstunden (h)', 'Sanitätsstunden (h)', 'Summe (h)']`,
  je Zeile `fmtHoursDec`-Werte (Komma-Dezimal — passt mit `;`-Trenner zu deutschem Excel),
  abschließende `['Gesamt', …]`-Zeile. Dateiname `lgc_gemeinde_<von>_<bis>.csv`.
- **PDF dependency-frei:** ein `@media print`-Block in `dashboard.html` blendet Navigation
  (`.tabs`), Kopf/Toolbar und alle `.tab-panel` außer dem Gemeinde-Panel aus und stylt die
  Tabelle druckfreundlich (schwarz auf weiß, sichtbare Rahmen). Der Button „Drucken / Als
  PDF" ruft `window.print()`; der Nutzer wählt im Druckdialog „Als PDF speichern". Keine
  PDF-Bibliothek.

## Edge Cases

- **Kein Tag im Zeitraum / keine Beteiligten** → Hinweistext statt leerer Tabelle.
- **Von > Bis** → `gemeindeReport` liefert leere `rows`; Render zeigt Hinweis (kein
  Absturz).
- **Fehlende logTypes** in den Daten → Wert `0,00 h`; Person ohne Wach/Sani erscheint
  wegen `sumMs > 0`-Filter ohnehin nicht.
- **Datumsfeld leer gelassen** → Fallback auf `gemeindeVon`/`gemeindeBis` (voller geladener
  Bereich).

## Tests

In `tests/test_dashboard.html` (vorhandenes Muster mit reinen Funktionen):
- `gemeindeReport`:
  - Zeitraumfilter inklusive Grenzen (Tag == vonDay und == bisDay zählen mit; Tag
    außerhalb zählt nicht).
  - Summierung je Person über mehrere Tage; `sumMs = wachMs + saniMs`.
  - Nur Beteiligte (`sumMs > 0`): Person mit ausschließlich z. B. Verwaltung erscheint
    nicht.
  - `totals` = Summe über alle `rows`.
  - Alphabetische Sortierung.
  - `vonDay > bisDay` → leere `rows`.
- `fmtHoursDec`: `0 → "0,00"`, `5400000 → "1,50"`, Rundung (`5340000 → "1,48"` ≈ 1,4833 h),
  deutsches Komma.

Kein DOM-/Print-Test (konsistent mit der bestehenden Dashboard-Teststrategie: reine
Funktionen testen, Rendering/Drucken manuell).

## Scope / YAGNI (bewusst NICHT in v1)

- Keine weiteren Spalten (Helfer/Verwaltung/Ausbildung/Anwesenheit).
- Kein Vereins-/Logo-Briefkopf, kein Mehrjahres-Vergleich.
- Keine programmatische PDF-Bibliothek (Druck-zu-PDF genügt).
- Keine Sortierung nach Stunden (alphabetisch genügt; ggf. später).
- Keine Persistenz der Von/Bis-Auswahl über Reloads hinweg.
