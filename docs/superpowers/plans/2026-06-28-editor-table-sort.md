# Editor-Tabelle chronologisch sortiert — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Die Editor-Tabellenansicht zeigt Einträge immer aufsteigend nach Stempelzeit (älteste oben), auch direkt nach dem Laden.

**Architecture:** Eine reine Funktion `sortByTimestamp(entries)` (neues, aufsteigend sortiertes Array, stabil bei gleichem Zeitstempel) wird in `renderTable` auf das von `visibleLog()` gelieferte Array angewandt. Reine Anzeige-Sortierung — `logData.log` bleibt unverändert, `visibleLog()` selbst bleibt unangetastet (damit `renderTimeline` unberührt bleibt).

**Tech Stack:** Vanilla JS (`editor-app.js`), headless Test-Suite (`tests/test_editor.html` via `npm test`).

## Global Constraints

- **1:1-Kopie:** `sortByTimestamp` kommt IDENTISCH in `editor-app.js` UND `tests/test_editor.html` (bestehendes Muster für reine Funktionen).
- **Aufsteigend** nach `zeitstempel` (`new Date(a.zeitstempel) - new Date(b.zeitstempel)`); **stabil** bei gleichem Zeitstempel; Eingabe-Array **nicht mutieren** (`[...entries].sort(...)`).
- **Reine Anzeige-Sortierung:** nur in `renderTable` anwenden, NICHT in `visibleLog()` (das auch `renderTimeline` speist). `logData.log` nie mutieren.
- **Kanonisches Testkommando:** `npm test`.

---

### Task 1: Reine Funktion `sortByTimestamp`

**Files:**
- Modify: `tests/test_editor.html` (Funktion + Tests)
- Modify: `editor-app.js` (Funktion)

**Interfaces:**
- Produces: `sortByTimestamp(entries)` → neues Array, aufsteigend nach `zeitstempel`, stabil bei Gleichstand, Eingabe unverändert.

- [ ] **Step 1: Failing-Test schreiben** — neue Suite ans Ende von `tests/test_editor.html` (vor dem abschließenden `render();`):

```javascript
// ═══════════════════════════════════════════════════════════════════════════════
// Suite – sortByTimestamp
// ═══════════════════════════════════════════════════════════════════════════════
suite('Suite – sortByTimestamp');
{
  const TSA = '2026-03-01T08:00:00.000Z';
  const TSB = '2026-03-01T10:00:00.000Z';
  const TSC = '2026-03-01T12:00:00.000Z';

  const inp = [
    { id: 3, zeitstempel: TSC },
    { id: 1, zeitstempel: TSA },
    { id: 2, zeitstempel: TSB },
  ];
  const sorted = sortByTimestamp(inp);
  eq('aufsteigend nach Zeit', [1, 2, 3], sorted.map(e => e.id));
  eq('Eingabe-Array nicht mutiert', [3, 1, 2], inp.map(e => e.id));

  // stabil: zwei gleich gestempelte Einträge behalten ihre relative Reihenfolge
  const tie = [
    { id: 'a', zeitstempel: TSB },
    { id: 'b', zeitstempel: TSA },
    { id: 'c', zeitstempel: TSB },
  ];
  eq('stabil bei gleichem Zeitstempel', ['b', 'a', 'c'], sortByTimestamp(tie).map(e => e.id));
}
```

- [ ] **Step 2: Test laufen lassen, Fehlschlag bestätigen**

Run: `npm test`
Expected: FAIL in `test_editor.html` — `sortByTimestamp is not defined`.

- [ ] **Step 3: Funktion implementieren** — in `tests/test_editor.html` (bei den anderen reinen Funktionen, z. B. direkt nach `recomputeDurations`) UND in `editor-app.js` (direkt nach `visibleLog`, also nach Zeile ~1945) identisch einfügen:

```javascript
function sortByTimestamp(entries) {
  return [...entries].sort((a, b) => new Date(a.zeitstempel) - new Date(b.zeitstempel));
}
```

- [ ] **Step 4: Test laufen lassen, Erfolg bestätigen**

Run: `npm test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add tests/test_editor.html editor-app.js
git commit -m "feat(editor): sortByTimestamp (reine, stabile Zeit-Sortierung)"
```

---

### Task 2: Sortierung in `renderTable` anwenden + Changelog

**Files:**
- Modify: `editor-app.js` (renderTable)
- Modify: `CHANGELOG.md`

**Interfaces:**
- Consumes: `sortByTimestamp` (Task 1), `visibleLog()` (bestehend).

- [ ] **Step 1: `renderTable` anpassen** — in `editor-app.js` die erste Zeile des Funktionskörpers von `renderTable` ändern.

  Vorher (`editor-app.js:1947-1948`):
```javascript
function renderTable(issues) {
  const log = visibleLog();
```

  Nachher:
```javascript
function renderTable(issues) {
  const log = sortByTimestamp(visibleLog());
```

- [ ] **Step 2: Regressionstests laufen lassen**

Run: `npm test`
Expected: PASS (alle Suiten grün; die Tabellen-Darstellung ist DOM-Code und nicht test-abgedeckt — konsistent mit der Editor-Teststrategie).

- [ ] **Step 3: Manuelle Sicht-Prüfung**

`editor.html` im Browser öffnen, eine `lgc_pif_*.json` mit unsortierten Einträgen laden, Tabellen-Tab ansehen. Erwartet: Zeilen erscheinen aufsteigend nach Stempelzeit, schon vor jeder Bearbeitung; Bearbeiten/Speichern eines Eintrags funktioniert weiterhin (Bearbeitung erfolgt über die `id`).

- [ ] **Step 4: Changelog-Eintrag** — in `CHANGELOG.md` direkt nach der Einleitung (vor `## [1.4.4]`) einfügen. Falls bereits ein `## [Unreleased]`-Abschnitt existiert (z. B. aus einem anderen Branch), stattdessen dort einen Punkt unter `### Geändert` ergänzen.

```markdown
## [Unreleased]

### Geändert

- **Editor: Tabellenansicht immer chronologisch** (`editor-app.js`): Die Tabelle zeigt die
  Einträge durchgehend aufsteigend nach Stempelzeit (älteste oben) — auch direkt nach dem
  Laden, nicht erst nach der ersten Bearbeitung. Reine Anzeige-Sortierung über die neue
  reine Funktion `sortByTimestamp`; gespeicherte Daten bleiben unverändert.

---
```

- [ ] **Step 5: Commit**

```bash
git add editor-app.js CHANGELOG.md
git commit -m "feat(editor): Tabellenansicht immer chronologisch sortiert"
```

---

## Self-Review

**1. Spec coverage:**
- Tabelle immer aufsteigend nach Stempelzeit → Task 2 (renderTable). ✓
- Reine, stabile, nicht-mutierende `sortByTimestamp`, 1:1 in beiden Dateien → Task 1. ✓
- Nur in `renderTable` (nicht `visibleLog`), Timeline unberührt → Task 2, Step 1. ✓
- Tests: verkehrte Reihenfolge → sortiert, Eingabe nicht mutiert, stabil → Task 1 Tests. ✓
- Edge Cases: leeres Log (leere Tabelle, unverändert); ungültiger Zeitstempel (`NaN` → stabile Position, kein Absturz; in der Praxis von `normalizeLogEntries` ausgefiltert) — durch `[...entries].sort(...)` ohne Sonderbehandlung abgedeckt. ✓
- YAGNI: kein Umschalter, keine Mehrspalten-Sortierung, keine Datenänderung → nicht im Plan. ✓

**2. Placeholder scan:** Keine TBD/TODO; alle Code-Schritte vollständig.

**3. Type consistency:** `sortByTimestamp(entries)→Array` einheitlich in Task 1 (Definition/Test) und Task 2 (Aufruf). `visibleLog()` unverändert genutzt. ✓
