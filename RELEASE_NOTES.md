# Release Notes – LifeguardClock v1.2.8

## Monatszuordnung über logischen lokalen Tag (Mitternachts-Bug behoben)

---

## Überblick

Stempel kurz nach Mitternacht (lokal etwa 22:00–04:00 in DE/CEST) wurden bisher
falsch zugeordnet — dem UTC-Monat statt dem logischen lokalen Monat. Konkret:

- Stempel um lokal `01.06. 00:30` (UTC `31.05. 22:30`) landete im Mai-PIF
- Editor-Validierung hatte denselben Bug doppelt (UTC-Slice + hardcoded
  Tagesgrenze=4)

Mit `CONFIG.dayBoundaryHour = 4` (Standard) gilt jetzt: alles vor lokal 04:00
zählt zum Vortag — sowohl für die PIF-Monatszuordnung als auch für die
Editor-Validierung.

---

## Änderungen im Detail

### Neue Helper

```js
logicalDayFromIso(iso, dayBoundaryHour?)    → '2026-05-31' (lokal, mit Boundary)
logicalMonthFromIso(iso, dayBoundaryHour?)  → '2026-05'
```

- Lokale Zeit-Komponenten (NICHT `toISOString` — das wäre wieder UTC)
- Vor `dayBoundaryHour` zum Vortag
- Optionaler Parameter erleichtert Testen
- 1:1-Copy in `lifeguardclock.js` und `editor-app.js` (separate Module)

### Migrierte Stellen

**`lifeguardclock.js:pushUserPif`** — Filter umgestellt von:
```js
.filter(e => ... && e.zeitstempel?.startsWith(month))
```
auf:
```js
.filter(e => ... && logicalMonthFromIso(e.zeitstempel) === month)
```

**`editor-app.js`** — `monthFromIso` komplett entfernt, alle 6 Aufrufer auf
`logicalMonthFromIso` umgestellt:
- `analyzeCrossMonthEntries` (3 Stellen)
- `addPair` (2 Stellen)
- `addSingle` (1 Stelle)

**`editor-app.js:buildValidationIssues`** — interne `logicalDay`-Funktion und
hardcoded `DAY_BOUNDARY = 4` entfernt. Die 4 internen Aufrufer nutzen jetzt den
globalen `logicalDayFromIso`. Vorher: derselbe UTC-Bug doppelt — einmal in der
Tagesgrenze, einmal im `d.toISOString().slice(0, 10)` für die Rückgabe.

### Tests

- **8 neue Tests** in `tests/test_LifeguardClock.html` Suite
  `logicalDayFromIso / logicalMonthFromIso`:
  - Mittags-Stempel (Kalendertag = logischer Tag)
  - 03:30 mit boundary=4 → Vortag
  - 04:00 mit boundary=4 → Kalendertag (Boundary genau erreicht)
  - Monatswechsel zu Mitternacht (01.06. 00:30 → logisch 31.05.)
  - boundary=0 (Tagesgrenze deaktiviert)
  - Leerer Input (`null`, `undefined`, `''`)
  - Ungültiger ISO-String
  - Identität `logicalMonthFromIso === logicalDayFromIso.slice(0,7)`

- **Zeitzonen-unabhängige Test-Konstruktion** via `localIso(year, month, day, hour, min)` —
  Tests laufen deterministisch in jeder Browser-Zeitzone.

- **`tests/test_editor.html`** Inline-Copies aktualisiert: die "1:1 kopierten"
  Editor-Helfer im Test-File wurden mit migriert. Vorher hätten die Tests den
  alten UTC-Slice-Bug gegen sich selbst getestet.

### Behobener Latent-Bug

Während der Implementierung wurde ein Operator-Präzedenz-Bug in der
Boundary-Fallback-Chain gefunden: bei `CONFIG === undefined` (literal undefined,
nicht "nicht deklariert") wäre `boundary === false` herausgekommen statt der
gewünschten `4`. Realistisch nur, wenn `config.js` komplett fehlschlägt — sauberer
Fix mit Zwischenvariable `cfgBoundary` jetzt drin.

---

## Datenmigration

**Keine.** Bestehende Daten in falschen Monats-PIFs (Mitternachts-Stempel aus
früheren Versionen) werden automatisch durch die nächste Monatsbereinigung in
die richtigen Monats-PIFs verschoben. Die Cross-Month-Move-Logik dafür existiert
seit längerem im Editor.

---

## Nicht in Scope

- **`dashboard-app.js:entryLogicalDay`** — Dashboard hat eigene, funktional
  korrekte Kopie der Helper-Logik. Keine Konsolidierung in v1.2.8 (würde
  funktionierenden Code anfassen ohne Bug zu fixen — Risiko ohne Mehrwert).
- **Integration-Tests für `pushUserPif`** mit Cross-Month-Szenario — würde
  localStorage + Fetch-Mock-Scaffolding brauchen, das aktuell nicht existiert.
  Helper-Unit-Tests decken die Kernlogik ab, der `.filter()`-Aufruf in
  `pushUserPif` ist trivial korrekt.

---

## Service Worker

- `CACHE_NAME` auf `lgc-shell-v33` erhöht.

## Version

- `APP_VERSION = '1.2.8'`
