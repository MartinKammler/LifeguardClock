# Design: Korrelation → Tätigkeits-Anteile (Dashboard-Übersicht)

**Datum:** 2026-05-31
**Status:** Freigegeben (Design), Implementierungsplan folgt

## Problem

Die Übersicht des Dashboards zeigt eine **Pearson-Korrelation über Personen**
(`renderCorrelation`/`pearsonR` in `dashboard-app.js`): pro Tätigkeit „Anwesenheit ↔ Typ"
mit einem Korrelationskoeffizienten. Auf dem aggregierten Gesamt-Dashboard ist das wenig
aussagekräftig (personenübergreifende Korrelation der Gesamtstunden, fragil bei wenigen
Personen, Balken nutzt `|r|` ohne Vorzeichen). Verständlichere Kennzahlen fehlen.

## Ziel

Die Korrelations-Sektion in der Übersicht durch zwei **club-weite, aggregierte**
Kennzahlen ersetzen:

- **Metrik A — Tätigkeits-Anteile:** Wieviel Prozent der geleisteten Arbeit entfällt auf
  jede Tätigkeit (ohne Anwesenheit, Summe 100%).
- **Metrik B — Abdeckung der Anwesenheit:** Für jede anwesenheitspflichtige Tätigkeit, wie
  viel Prozent der Anwesenheit damit gefüllt wurde.

## Datenbasis (vorhanden)

`renderOverview` berechnet bereits club-weite Gesamtsummen
`totals[typ]` = Summe der Millisekunden über alle Tage und Personen des geladenen
Zeitraums. Beide neuen Metriken arbeiten ausschließlich auf `totals`.

## Lösung

### Entfernen

- `pearsonR(xs, ys)` und `renderCorrelation(ptotals)` werden entfernt.
- Der DOM-Container `corr-section`/`corr-grid` wird für die neue Sektion
  umgewidmet (Titel in `dashboard.html` anpassen, Tile/Balken-CSS wiederverwenden).
- Das bisherige **≥ 3-Personen-Gate entfällt** (war nur für die Korrelationsstatistik).
- Unverändert: die „% der Anwesenheit"-Karten in der **Personen-Detailansicht**
  (`renderPersonDetail`) — die bleiben wie sie sind.

### Metrik A — Tätigkeits-Anteile (ohne Anwesenheit)

- Nenner `base` = Σ `totals[t]` über alle Typen **außer** `anwesenheit`.
- Pro Tätigkeit `t` (≠ `anwesenheit`) mit `totals[t] > 0`:
  `anteil = totals[t] / base * 100`. Die Anteile summieren sich zu 100%.
- Anzeige: je Tätigkeit ein Balken „**\<Label\> — XX %**" plus Stunden (`fmtH`),
  absteigend nach Anteil sortiert.
- `base === 0` → Hinweis „Keine Tätigkeits-Stunden", keine Balken.

### Metrik B — Pflichtige Tätigkeiten vs. Anwesenheit

- „Pflichtig" = Typ, dessen Konfig-`autoStartKeys` `anwesenheit` enthält
  (typisch: Wachdienst, Sanitätsdienst, Helfer; **nicht** Ausbildung/Verwaltung).
- `anwMs = totals['anwesenheit']`.
- Pro pflichtige Tätigkeit `t` mit `totals[t] > 0`:
  `quote = totals[t] / anwMs * 100`. Anzeige „**\<Label\> — XX % der Anwesenheit**".
  Balkenbreite auf 100% gedeckelt (`Math.min(quote, 100)`), **die Zahl darf > 100%**
  sein (mehrere Dienste können parallel zur selben Anwesenheit laufen).
- `anwMs === 0` → Block ausblenden (keine Division).

> Hinweis: Echte zeitliche Überdeckung (Vereinigung der Intervalle) ist mit den
> aggregierten Stundensummen nicht berechenbar; die Quote ist bewusst die einfache
> Verhältniszahl je Tätigkeit. Summe über Tätigkeiten kann daher > 100% sein.

### Architektur / Komponenten

Zwei **reine Funktionen** in `dashboard-app.js` (unabhängig testbar):

```
activityShares(totals, types)
  → [{ type, pct }]  // type ≠ 'anwesenheit', totals[type] > 0, pct = Anteil an base; absteigend
attendanceCoverage(totals, types, requiresAnw)
  → [{ type, pct }]  // requiresAnw(type) === true, totals[type] > 0, pct = totals[type]/anwMs*100
```

- `requiresAnw` ist eine Funktion/Map `logType → boolean`, abgeleitet aus der Typ-Konfig
  (`autoStartKeys?.includes('anwesenheit')`).
- `_buildCfgMap` (Z. 54) wird erweitert, sodass `CFG_TYPE_MAP[logType]` zusätzlich
  `requiresAnwesenheit` führt; `T_INFO` reicht es weiter.
- Neue `renderActivityShares(totals)` ersetzt den `renderCorrelation(ptotals)`-Aufruf in
  `renderOverview`; rendert beide Metrik-Blöcke in die (umgewidmete) Sektion.

### Datenfluss

`renderOverview` → `totals` (club-weit) → `renderActivityShares(totals)` →
`activityShares` + `attendanceCoverage` → Balken-HTML in `corr-section`.

## Zu verifizieren (Implementierungs-Risiko)

Die `autoStartKeys` müssen im Dashboard verfügbar sein. Quelle ist `lgc_type_config`
(localStorage, von LifeguardClock geschrieben) bzw. `CONFIG.types`. **Im Plan zu prüfen:**
ob `lgc_type_config` die `autoStartKeys` enthält. Falls nicht:
- bevorzugt aus `CONFIG.types` ableiten, oder
- aus der Cloud `lgc_types.json` (das Dashboard lädt ohnehin Cloud-Daten), oder
- als letzte Rückfalloption eine feste Menge (`wachdienst`, `sanitaetsdienst`, `helfer`).

Metrik A ist unabhängig davon und funktioniert immer.

## Betroffene Dateien

| Datei | Änderung |
|---|---|
| `dashboard-app.js` | `pearsonR`/`renderCorrelation` entfernen; `activityShares`, `attendanceCoverage`, `renderActivityShares`; `_buildCfgMap`/`T_INFO` um `requiresAnwesenheit` |
| `dashboard.html` | Sektions-Titel (`corr-section`) anpassen |
| `tests/test_dashboard.html` | Tests für `activityShares` und `attendanceCoverage` |
| Release-Dateien | Versionsbump beim Release |

## Tests (`tests/test_dashboard.html`)

- **activityShares:**
  - drei Tätigkeiten + Anwesenheit → Anteile ohne Anwesenheit, Summe = 100
  - Typ mit 0 h wird ausgelassen
  - `base === 0` (nur Anwesenheit, keine Tätigkeit) → leeres Array
- **attendanceCoverage:**
  - pflichtige Typen → `totals[t]/anwMs*100`; nicht-pflichtige ausgelassen
  - `anwMs === 0` → leeres Array
  - Quote > 100% möglich (Typ-Stunden > Anwesenheit) wird nicht gedeckelt im Wert

`npm test` muss grün sein (headless Runner).

## Nicht-Ziele (YAGNI)

- Keine Intervall-/Überlappungs-Analyse (nur aggregierte Stunden).
- Keine Änderung an der Personen-Detailansicht.
- Keine neuen Tabs/Exporte.
- Keine Beibehaltung der Pearson-Korrelation (wird ersetzt, nicht ergänzt).

## Erfolgskriterium

Die Übersicht zeigt statt der Korrelation: (A) die prozentualen Tätigkeits-Anteile (ohne
Anwesenheit, Summe 100%) und (B) je pflichtiger Tätigkeit deren Anteil an der Anwesenheit.
Beide aus den club-weiten `totals`, ohne Personen-Mindestzahl.

## Rest-Risiken

- `autoStartKeys`-Verfügbarkeit (s. o.) — bestimmt, ob Metrik B die richtigen Typen
  erkennt; Fallback definiert.
- Metrik-B-Quoten > 100% sind fachlich korrekt, aber erklärungsbedürftig (parallele
  Dienste) — ggf. später ein kurzer Tooltip.
