# Design: Monatszuordnung über logischen lokalen Tag

**Datum:** 2026-05-22
**Findings:** #4 (PIF-Monat aus UTC-ISO) + #5 (Editor-Validierung mit hardcoded Tagesgrenze)
**Geplante Version:** 1.2.8

---

## Ziel

Stempel-Zeitstempel werden in der App als ISO-UTC-Strings gespeichert. Für die
fachliche Zuordnung (welche PIF, welcher logische Tag) ist aber die lokale
Zeitzone plus konfigurierte Tagesgrenze (`CONFIG.dayBoundaryHour`, Default 4)
maßgeblich.

Aktuell verwenden zwei Stellen den UTC-Prefix:

1. `lifeguardclock.js:pushUserPif`-Filter: `e.zeitstempel?.startsWith(month)` —
   slice'd den UTC-Anteil des ISO-Strings.
2. `editor-app.js:monthFromIso`: gibt `String(iso).slice(0, 7)` zurück.

Konsequenz: Ein Stempel um lokal 00:30 CEST landet in UTC-Mai (`2026-05-31T22:30Z`),
obwohl der lokale Kalendertag bereits Juni ist. Der Eintrag landet im Mai-PIF,
der Editor sieht ihn dort, Validierungs-Issues werden für den falschen Tag erzeugt.

Zusätzlich verwendet `editor-app.js:buildValidationIssues.logicalDay` eine
hardcoded `DAY_BOUNDARY = 4` und konvertiert nach Datumsmanipulation wieder per
`toISOString().slice(0,10)` zurück nach UTC — derselbe Off-by-Bug doppelt.

Ziel: Zwei zentrale Helper `logicalDayFromIso` / `logicalMonthFromIso` ablösen
die UTC-basierten Stellen.

---

## Scope

**Im Scope:**

- Neue Helper `logicalDayFromIso(iso, dayBoundaryHour)` und `logicalMonthFromIso(iso, dayBoundaryHour)` in `lifeguardclock.js` (mit 1:1-Copy in `editor-app.js` wegen Modul-Trennung)
- `pushUserPif`-Filter umgestellt auf `logicalMonthFromIso(...) === month`
- `monthFromIso` in editor-app.js gelöscht; alle 6 Aufrufer auf `logicalMonthFromIso` umgestellt
- `buildValidationIssues.logicalDay`-Inner-Funktion + `DAY_BOUNDARY=4`-Konstante durch globalen Helper ersetzt
- Test-Suite (~7 Tests) für die neuen Helper in `tests/test_LifeguardClock.html`

**Nicht im Scope:**

- **Dashboard-Konsolidierung:** `dashboard-app.js` hat schon eine korrekte
  inline-Funktion `entryLogicalDay` (Zeile 139-148). Funktional richtig, nur
  duplizierter Code. Refactoring birgt Regressionsrisiko ohne Nutzen — bleibt.
- **Datenmigration:** PIFs, die historisch im falschen Monat landeten, werden
  durch die nächste Monatsbereinigung automatisch verschoben (Cross-Month-Move-Logik
  ist schon da).
- **Service-Worker-Caching:** kein PIF-Caching, kein Spezialfall.
- **Per-Aufrufer-Tests** für `pushUserPif`-Filter und Validierungs-Pfad — der
  Helper ist getestet, das genügt (gleicher Trade-off wie v1.2.7).

---

## Architektur

Ein einziger, klar definierter Helper, gespiegelt in beiden Hauptdateien.

```js
// Logische Tagesgrenze: Stempel vor dayBoundaryHour Uhr lokal gelten zum Vortag.
// Lokale Zeit-Komponenten (NICHT toISOString — das wäre wieder UTC).
function logicalDayFromIso(iso, dayBoundaryHour) {
  if (!iso) return '';
  const boundary = dayBoundaryHour ?? (typeof CONFIG !== 'undefined' && CONFIG?.dayBoundaryHour) ?? 4;
  const d = new Date(iso);
  if (isNaN(d)) return '';
  if (d.getHours() < boundary) d.setDate(d.getDate() - 1);
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`;
}

function logicalMonthFromIso(iso, dayBoundaryHour) {
  return logicalDayFromIso(iso, dayBoundaryHour).slice(0, 7);
}
```

**Eigenschaften:**

- `dayBoundaryHour` ist optional → erleichtert Testen ohne CONFIG-Mock
- Default-Fallback identisch zur bestehenden Dashboard-Variante: `typeof`-Guard,
  damit der Helper auch greift, wenn `CONFIG` nicht geladen ist (Edge-Case bei
  geöffnetem Editor ohne config.js)
- Leerer/ungültiger Input → leerer String (konsistent zum bisherigen Verhalten
  von `monthFromIso(null)` etc.)
- Lokale Zeit-Komponenten beim Output → kein UTC-Conversion mehr

---

## Migrationen

### `lifeguardclock.js`

**`pushUserPif`-Filter** (aktuell Zeile ~1708, innerhalb der `mergeFn`-Closure):

```js
// vorher
.filter(e => e.nutzer === user.name && e.zeitstempel?.startsWith(month))

// nachher
.filter(e => e.nutzer === user.name && logicalMonthFromIso(e.zeitstempel) === month)
```

Eine Stelle.

### `editor-app.js`

**`monthFromIso` löschen** (Zeile 141):

```js
function monthFromIso(iso) { return iso ? String(iso).slice(0, 7) : ''; }  // GELÖSCHT
```

**6 Aufrufer umstellen** (Zeilen 521, 524, 528, 1504, 1526, 1576):

`monthFromIso(...)` → `logicalMonthFromIso(...)` — direkter String-Replace.

**`buildValidationIssues`** (Zeile 1044-1051) — die innere `logicalDay`-Funktion
und `DAY_BOUNDARY = 4` werden entfernt; die Aufrufer im Body verweisen jetzt auf
den globalen `logicalDayFromIso`.

Vorher:
```js
function buildValidationIssues(enrichedEntries, typesConfig) {
  const DAY_BOUNDARY = 4;
  function logicalDay(isoTs) {
    const d = new Date(isoTs);
    if (d.getHours() < DAY_BOUNDARY) d.setDate(d.getDate() - 1);
    return d.toISOString().slice(0, 10);
  }
  // ... uses logicalDay(...) ...
}
```

Nachher:
```js
function buildValidationIssues(enrichedEntries, typesConfig) {
  // (innere logicalDay + DAY_BOUNDARY entfernt; verwendet globalen logicalDayFromIso)
  // ... uses logicalDayFromIso(...) ...
}
```

---

## Tests

Neue Suite `logicalDayFromIso / logicalMonthFromIso` in `tests/test_LifeguardClock.html`.
Tests übergeben `dayBoundaryHour` explizit, damit sie unabhängig von Browser-CONFIG laufen.

**Test-Strategie für Zeitzonen-Unabhängigkeit:** Tests konstruieren ISO-Strings
aus lokalen Zeit-Komponenten über `new Date(year, month-1, day, hour, min)` und
serialisieren mit `.toISOString()`. So sind sowohl Eingabe als auch erwartete
Ausgabe an dieselbe lokale Zeitzone gebunden — Tests laufen deterministisch in
jeder Browser-Zeitzone.

Geplante Test-Fälle (~7):

1. **Mittags-Stempel** (lokal 12:00) → logischer Tag = Kalendertag (unabhängig von Boundary)
2. **03:30 mit boundary=4** → logischer Tag = Vortag (vor Tagesgrenze)
3. **04:00 mit boundary=4** → logischer Tag = Kalendertag (Boundary erreicht, gilt nicht mehr Vortag)
4. **`logicalMonthFromIso` extrahiert YYYY-MM** aus dem logischen Tag
5. **Monatswechsel zu Mitternacht** (lokal 01.06. 00:30 mit boundary=4) → logischer Tag = `2026-05-31`, logischer Monat = `2026-05`
6. **Leerer Input** → `''`
7. **Ungültiger ISO** (`'foobar'`) → `''`
8. **boundary=0** (Tagesgrenze deaktiviert) → logischer Tag = Kalendertag immer

**Keine Tests** für `pushUserPif`-Filter oder Validierungs-Pfad — die delegieren
auf den getesteten Helper, durch Code-Review abgesichert (gleicher Trade-off wie v1.2.7).

---

## Was sich NICHT ändert

- PIF-Dateiformat
- Service Worker
- Datenmigration nötig: nein (Monatsbereinigung gleicht später ab)
- Dashboard-app.js
- `todayISO()` in lifeguardclock.js (schon korrekt)
- Andere Cloud-Dateien
