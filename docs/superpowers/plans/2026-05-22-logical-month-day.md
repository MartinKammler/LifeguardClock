# Monatszuordnung über logischen lokalen Tag Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Stempel-Zuordnung zu PIF-Monaten und Validierungs-Tagen verwendet die lokale Tagesgrenze (`CONFIG.dayBoundaryHour`) statt UTC-ISO-Prefix.

**Architecture:** Zwei neue Helper-Funktionen `logicalDayFromIso(iso, dayBoundaryHour)` und `logicalMonthFromIso(iso, dayBoundaryHour)` werden in `lifeguardclock.js` und `editor-app.js` definiert (separate Module → identische 1:1-Kopie wie bei ETag-Helpern in v1.2.6). `pushUserPif`-Filter, alle 6 `monthFromIso`-Aufrufer im Editor und die interne `logicalDay`/`DAY_BOUNDARY`-Logik in `buildValidationIssues` werden auf die neuen Helper umgestellt. Die alte `monthFromIso`-Funktion wird gelöscht.

**Tech Stack:** Vanilla JS, browser-based HTML test runner. Keine externen Abhängigkeiten, keine Datenmigration nötig (existierende PIFs werden später durch Monatsbereinigung sortiert).

---

## File Map

| File | Change |
|---|---|
| `lifeguardclock.js` | + 2 Helper (`logicalDayFromIso`, `logicalMonthFromIso`); `pushUserPif`-Filter umgestellt |
| `editor-app.js` | + 2 Helper (1:1-Copy); `monthFromIso` gelöscht; 6 Aufrufer umgestellt; `buildValidationIssues.logicalDay` + `DAY_BOUNDARY=4` entfernt |
| `tests/test_LifeguardClock.html` | + 1:1-Helper-Copy + neue Test-Suite (8 Tests) |

---

## Context for the Implementer

**Bug-Quelle:**
- `editor-app.js:141` — `monthFromIso(iso) = String(iso).slice(0, 7)` → liefert UTC-Monat aus dem ISO-String, nicht den lokalen logischen Monat
- `lifeguardclock.js:1708` — `e.zeitstempel?.startsWith(month)` → vergleicht ebenfalls UTC-Prefix
- `editor-app.js:1046-1051` — `buildValidationIssues` hat eine interne `logicalDay`-Funktion mit hardcoded `DAY_BOUNDARY = 4` und nutzt `d.toISOString().slice(0,10)` für die Rückgabe → derselbe UTC-Bug doppelt

**Beispiel:** Lokal `2026-06-01 00:30 CEST` = UTC `2026-05-31T22:30:00.000Z`. Der UTC-Slice gibt "2026-05", lokal ist aber Juni.

**Existierender korrekter Code** (zum Vergleich):
- `lifeguardclock.js:485-491` `todayISO()` — nutzt lokale Komponenten via `getFullYear()/getMonth()/getDate()`
- `dashboard-app.js:139-148` `entryLogicalDay()` — bereits korrekt, **nicht in Scope dieser Migration**

**Tagesgrenze-Default:** `CONFIG.dayBoundaryHour ?? 4`. Im Editor kann `CONFIG` theoretisch undefined sein (separate Script-Tags) → `typeof CONFIG !== 'undefined'`-Guard wie im Dashboard.

**Helper-Signatur:**
```js
logicalDayFromIso(iso, dayBoundaryHour?) → 'YYYY-MM-DD' or ''
logicalMonthFromIso(iso, dayBoundaryHour?) → 'YYYY-MM' or ''
```

Optionaler `dayBoundaryHour`-Parameter dient ausschließlich der Testbarkeit (explizit übergeben statt CONFIG-Mock).

**Test-Strategie für Zeitzonen-Unabhängigkeit:** Tests konstruieren ISO-Strings via `new Date(year, month-1, day, hour, min).toISOString()`. So sind Eingabe UND erwartete Ausgabe an dieselbe lokale Zeitzone gebunden — Tests laufen deterministisch in jeder Browser-Zeitzone.

**Test-Suite-Position:** Nach der letzten bestehenden Suite (`davPutJsonWithEtag + pifPutWithMerge`, beginnt bei ~Zeile 3671), vor dem `Auswertung`-Block (~Zeile 3828).

---

## Task 1: Helper-Funktionen + Tests

**Files:**
- Modify: `lifeguardclock.js` — Helper einfügen direkt nach `todayISO()` (~Zeile 492)
- Modify: `editor-app.js` — 1:1-Copy einfügen direkt nach `monthFromIso` (~Zeile 141)
- Modify: `tests/test_LifeguardClock.html` — 1:1-Copy + 8-Test-Suite vor `Auswertung`-Block

- [ ] **Step 1: Helper in `lifeguardclock.js` einfügen**

Finde die Funktion `todayISO()` (Zeile 485-492). Direkt nach ihrem schließenden `}` (Zeile 492, vor `function currentHHMM`) einfügen:

```js
// Logischer Tag eines Stempel-Zeitstempels: lokale Zeit-Komponenten, vor dayBoundaryHour
// gelten als Vortag. Liefert 'YYYY-MM-DD' oder '' bei ungültigem Input.
function logicalDayFromIso(iso, dayBoundaryHour) {
  if (!iso) return '';
  const boundary = dayBoundaryHour ?? (typeof CONFIG !== 'undefined' && CONFIG?.dayBoundaryHour) ?? 4;
  const d = new Date(iso);
  if (isNaN(d)) return '';
  if (d.getHours() < boundary) d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
}

function logicalMonthFromIso(iso, dayBoundaryHour) {
  return logicalDayFromIso(iso, dayBoundaryHour).slice(0, 7);
}
```

Note: `pad` ist in lifeguardclock.js eine globale Funktion (`function pad(n) { return String(n).padStart(2, '0'); }` weiter unten in der Datei).

- [ ] **Step 2: Helper in `editor-app.js` einfügen**

Finde `function monthFromIso(iso)` in `editor-app.js:141`. **NICHT** löschen — das passiert in Task 2. Direkt nach ihrer Zeile 141 einfügen (also nach dem `}` der Einzeiler-Funktion):

```js

// Logischer Tag eines Stempel-Zeitstempels: lokale Zeit-Komponenten, vor dayBoundaryHour
// gelten als Vortag. Liefert 'YYYY-MM-DD' oder '' bei ungültigem Input.
// 1:1-Copy aus lifeguardclock.js.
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

Note: Im Editor wird `p` als interne Pfeilfunktion definiert, weil `pad` dort nicht global verfügbar ist (anders als in lifeguardclock.js). Sonst byte-identische Logik.

- [ ] **Step 3: 1:1-Helper-Copy + Test-Suite in `tests/test_LifeguardClock.html` einfügen**

Finde die letzte bestehende Suite `suite('davPutJsonWithEtag + pifPutWithMerge');`. Suche rückwärts nach dem nächsten `/* ══════ Auswertung ══════ */`-Block am Ende der Tests. Direkt VOR diesem `Auswertung`-Block (also nach allen bestehenden Suites) einfügen:

```js
/* ══════════════════════════════════════════════════════════════
   logicalDayFromIso / logicalMonthFromIso
══════════════════════════════════════════════════════════════ */
// 1:1 aus lifeguardclock.js (mit lokaler `p`-Funktion statt globalem `pad`)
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

// Helper: ISO-String aus lokalen Komponenten konstruieren (zeitzonenunabhängige Tests)
function localIso(year, month, day, hour, min) {
  return new Date(year, month - 1, day, hour, min, 0).toISOString();
}

suite('logicalDayFromIso / logicalMonthFromIso');

await test('Mittags-Stempel: logischer Tag = Kalendertag', () => {
  const iso = localIso(2026, 6, 15, 12, 0);
  assertEqual(logicalDayFromIso(iso, 4), '2026-06-15');
  assertEqual(logicalMonthFromIso(iso, 4), '2026-06');
});

await test('03:30 lokal mit boundary=4 → logischer Tag = Vortag', () => {
  const iso = localIso(2026, 6, 15, 3, 30);
  assertEqual(logicalDayFromIso(iso, 4), '2026-06-14', 'vor 04:00 gilt zum Vortag');
});

await test('04:00 lokal mit boundary=4 → logischer Tag = Kalendertag (Boundary erreicht)', () => {
  const iso = localIso(2026, 6, 15, 4, 0);
  assertEqual(logicalDayFromIso(iso, 4), '2026-06-15', 'genau Boundary zählt zum heutigen Tag');
});

await test('Monatswechsel zu Mitternacht: 01.06. 00:30 mit boundary=4 → logischer Tag = 31.05.', () => {
  const iso = localIso(2026, 6, 1, 0, 30);
  assertEqual(logicalDayFromIso(iso, 4), '2026-05-31');
  assertEqual(logicalMonthFromIso(iso, 4), '2026-05', 'monatsübergreifend korrekt zurück');
});

await test('boundary=0 (Tagesgrenze deaktiviert): logischer Tag = Kalendertag immer', () => {
  assertEqual(logicalDayFromIso(localIso(2026, 6, 15, 0, 30), 0), '2026-06-15');
  assertEqual(logicalDayFromIso(localIso(2026, 6, 15, 3, 59), 0), '2026-06-15');
  assertEqual(logicalDayFromIso(localIso(2026, 6, 15, 23, 59), 0), '2026-06-15');
});

await test('Leerer Input → ""', () => {
  assertEqual(logicalDayFromIso('', 4), '');
  assertEqual(logicalDayFromIso(null, 4), '');
  assertEqual(logicalDayFromIso(undefined, 4), '');
  assertEqual(logicalMonthFromIso('', 4), '');
});

await test('Ungültiger ISO → ""', () => {
  assertEqual(logicalDayFromIso('foobar', 4), '');
  assertEqual(logicalDayFromIso('not-a-date', 4), '');
  assertEqual(logicalMonthFromIso('garbage', 4), '');
});

await test('logicalMonthFromIso ist immer die ersten 7 Zeichen von logicalDayFromIso', () => {
  const iso = localIso(2026, 6, 15, 12, 0);
  assertEqual(logicalMonthFromIso(iso, 4), logicalDayFromIso(iso, 4).slice(0, 7));
  assertEqual(logicalMonthFromIso(iso, 0), logicalDayFromIso(iso, 0).slice(0, 7));
});
```

- [ ] **Step 4: Tests im Browser ausführen**

Öffne `tests/test_LifeguardClock.html` im Browser. Erwartung: neue Suite `logicalDayFromIso / logicalMonthFromIso` zeigt 8 ✓ Tests. Alle vorherigen Suites bleiben grün.

- [ ] **Step 5: Commit**

```bash
git add lifeguardclock.js editor-app.js tests/test_LifeguardClock.html
git commit -m "feat: add logicalDayFromIso + logicalMonthFromIso helpers"
```

---

## Task 2: Migration aller Aufrufer

**Files:**
- Modify: `lifeguardclock.js` — `pushUserPif`-Filter (1 Zeile)
- Modify: `editor-app.js` — `monthFromIso` löschen + 6 Aufrufer umstellen + `buildValidationIssues` säubern

- [ ] **Step 1: `pushUserPif`-Filter in `lifeguardclock.js` umstellen**

Finde Zeile 1708 in `lifeguardclock.js` (innerhalb von `pushUserPif`):

```js
  const localEntries = getLogByMonth(month)
    .filter(e => e.nutzer === user.name && e.zeitstempel?.startsWith(month))
    .filter(e => !_cutoff || !e.zeitstempel || e.zeitstempel >= _cutoff);
```

Ersetze die `startsWith(month)`-Zeile mit:

```js
  const localEntries = getLogByMonth(month)
    .filter(e => e.nutzer === user.name && logicalMonthFromIso(e.zeitstempel) === month)
    .filter(e => !_cutoff || !e.zeitstempel || e.zeitstempel >= _cutoff);
```

Eine einzige Zeilen-Änderung. Der Rest von `pushUserPif` bleibt unverändert.

- [ ] **Step 2: `monthFromIso` in `editor-app.js` löschen**

Finde Zeile 141 in `editor-app.js`:

```js
function monthFromIso(iso) { return iso ? String(iso).slice(0, 7) : ''; }
```

**Lösche genau diese Zeile.** Die danach von Task 1 eingefügten `logicalDayFromIso` und `logicalMonthFromIso` bleiben unverändert stehen.

- [ ] **Step 3: 6 `monthFromIso`-Aufrufer in `editor-app.js` umstellen**

Folgende Stellen ändern (Reihenfolge im File von oben nach unten):

**3a — Zeile ~521** (innerhalb `analyzeCrossMonthEntries`):

Vor:
```js
    const misplaced = entries.filter(e => monthFromIso(e.zeitstempel) !== fileMonth);
```
Nach:
```js
    const misplaced = entries.filter(e => logicalMonthFromIso(e.zeitstempel) !== fileMonth);
```

**3b — Zeile ~524** (gleiche Funktion):

Vor:
```js
    modifiedPifs[key] = { ...pif, entries: entries.filter(e => monthFromIso(e.zeitstempel) === fileMonth) };
```
Nach:
```js
    modifiedPifs[key] = { ...pif, entries: entries.filter(e => logicalMonthFromIso(e.zeitstempel) === fileMonth) };
```

**3c — Zeile ~528** (gleiche Funktion):

Vor:
```js
      const targetMonth    = monthFromIso(entry.zeitstempel);
```
Nach:
```js
      const targetMonth    = logicalMonthFromIso(entry.zeitstempel);
```

**3d — Zeile ~1504** (in `addPair`):

Vor:
```js
    const pairMonth = monthFromIso(vonIso);
```
Nach:
```js
    const pairMonth = logicalMonthFromIso(vonIso);
```

**3e — Zeile ~1526** (in `addPair`):

Vor:
```js
  const pairMonth   = monthFromIso(vonIso);
```
Nach:
```js
  const pairMonth   = logicalMonthFromIso(vonIso);
```

**3f — Zeile ~1576** (in `addSingle`):

Vor:
```js
    const month = monthFromIso(zeitstempel);
```
Nach:
```js
    const month = logicalMonthFromIso(zeitstempel);
```

- [ ] **Step 4: `buildValidationIssues` säubern**

Finde Zeile 1045-1051 in `editor-app.js`:

```js
function buildValidationIssues(enrichedEntries, typesConfig) {
  const DAY_BOUNDARY = 4;
  function logicalDay(isoTs) {
    const d = new Date(isoTs);
    if (d.getHours() < DAY_BOUNDARY) d.setDate(d.getDate() - 1);
    return d.toISOString().slice(0, 10);
  }
```

Ersetze die erste Funktionszeile durch eine schlanke Version (löscht 6 Zeilen):

```js
function buildValidationIssues(enrichedEntries, typesConfig) {
```

Dann alle 4 inner-`logicalDay(...)`-Aufrufe in derselben Funktion umstellen (alle stehen im Body von `buildValidationIssues`):

**4a — Zeile ~1066:**

Vor:
```js
            logicalDate: logicalDay(openStart.zeitstempel), mainEntry: null,
```
Nach:
```js
            logicalDate: logicalDayFromIso(openStart.zeitstempel), mainEntry: null,
```

**4b — Zeile ~1073:**

Vor:
```js
            logicalDate: logicalDay(e.zeitstempel), mainEntry: e,
```
Nach:
```js
            logicalDate: logicalDayFromIso(e.zeitstempel), mainEntry: e,
```

**4c — Zeile ~1079:**

Vor:
```js
              logicalDate: logicalDay(openStart.zeitstempel), mainEntry: null,
```
Nach:
```js
              logicalDate: logicalDayFromIso(openStart.zeitstempel), mainEntry: null,
```

**4d — Zeile ~1088:**

Vor:
```js
        logicalDate: logicalDay(openStart.zeitstempel), mainEntry: openStart,
```
Nach:
```js
        logicalDate: logicalDayFromIso(openStart.zeitstempel), mainEntry: openStart,
```

- [ ] **Step 5: Verifikation**

Suche in `editor-app.js`:
- `monthFromIso` → **0 Treffer** (Funktion + alle 6 Aufrufer weg)
- `logicalMonthFromIso` → **7 Treffer** (1 Helper-Def + 6 Aufrufer)
- `logicalDayFromIso` → **5 Treffer** (1 Helper-Def + 4 in buildValidationIssues)
- `DAY_BOUNDARY = 4` → **0 Treffer** (Konstante weg)
- `function logicalDay(` → **0 Treffer** (innere Funktion weg)

Suche in `lifeguardclock.js`:
- `startsWith(month)` → **0 Treffer** (Filter migriert)
- `logicalMonthFromIso` → **2 Treffer** (1 Helper-Def + 1 in pushUserPif)
- `logicalDayFromIso` → **2 Treffer** (1 Helper-Def + 1 in logicalMonthFromIso intern)

Falls eine Zahl nicht stimmt → Schritte nochmal durchgehen.

- [ ] **Step 6: Tests erneut ausführen**

Öffne `tests/test_LifeguardClock.html`. Erwartung: alle Suites grün, insbesondere die neue Suite `logicalDayFromIso / logicalMonthFromIso` von Task 1.

- [ ] **Step 7: Commit**

```bash
git add lifeguardclock.js editor-app.js
git commit -m "refactor: replace UTC-based monthFromIso with logicalMonthFromIso"
```

---

## Self-Review Checklist (done)

**Spec coverage:**
- ✅ `logicalDayFromIso(iso, dayBoundaryHour)` Helper — Task 1 Step 1+2
- ✅ `logicalMonthFromIso(iso, dayBoundaryHour)` Helper — Task 1 Step 1+2
- ✅ 1:1-Copy in beiden Files (Modul-Trennung) — Task 1 Step 1+2
- ✅ `pushUserPif`-Filter migriert — Task 2 Step 1
- ✅ `monthFromIso` gelöscht — Task 2 Step 2
- ✅ 6 Aufrufer auf `logicalMonthFromIso` umgestellt — Task 2 Step 3
- ✅ `buildValidationIssues.logicalDay` + `DAY_BOUNDARY` entfernt — Task 2 Step 4
- ✅ 4 inner-Aufrufe in `buildValidationIssues` migriert — Task 2 Step 4
- ✅ Test-Suite mit 8 Tests (Spec sagte ~7) — Task 1 Step 3
- ✅ Zeitzonen-Unabhängigkeits-Pattern (`localIso`-Helper) — Task 1 Step 3

**Placeholder-Scan:** Keine TBDs, kein "TODO", kein "implement later", alle Code-Blöcke vollständig.

**Type-Consistency:**
- Signatur `logicalDayFromIso(iso, dayBoundaryHour?)` durchgängig in beiden Files + Tests
- `logicalMonthFromIso(iso, dayBoundaryHour?)` durchgängig
- Beide returnen Strings (`'YYYY-MM-DD'` oder `'YYYY-MM'`, mit `''`-Fallback)
- `boundary`-Default-Reihenfolge identisch: `dayBoundaryHour ?? (typeof CONFIG !== 'undefined' && CONFIG?.dayBoundaryHour) ?? 4`
- `pad` (lifeguardclock.js global) vs. `p`-arrow (editor + Tests, weil `pad` dort nicht global ist) — bewusst dokumentiert
