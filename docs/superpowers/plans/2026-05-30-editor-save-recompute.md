# Editor Save-Recompute + Plausibilitäts-Gate — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Beim Speichern im Editor wird `dauer_ms` jedes Stops aus dem aktuellen Struktur-Stand neu abgeleitet (`Stop − zugehöriger Start`), und das Speichern wird strikt blockiert, solange offene Starts / Orphan-Stops / Doppel-Starts existieren.

**Architecture:** Eine neue reine Funktion `recomputeDurations(log)` (sequentielles Pairing pro `nutzer|typ`, ignoriert Tombstones) leitet alle Stop-Dauern ab. `saveToCloud()` bekommt am Anfang ein Gate über das bestehende `validatePairs(log)`: bei strukturellen Issues Abbruch + Sprung in den Validierungs-Tab, sonst `recomputeDurations` und dann der unveränderte 3-Way-Merge + PUT.

**Tech Stack:** Vanilla JS (kein Build, keine Module). Tests: `tests/test_editor.html` (Browser-Harness mit `suite`/`eq`/`ok`), ausführbar headless via `npm test` (`run-tests.mjs`, seit v1.4.1).

Spec: `docs/superpowers/specs/2026-05-30-editor-save-recompute-design.md`

---

## File Structure

| Datei | Verantwortung / Änderung |
|---|---|
| `editor-app.js` | neue reine Funktion `recomputeDurations(log)`; Gate + Aufruf am Anfang von `saveToCloud()` |
| `tests/test_editor.html` | identische Kopie von `recomputeDurations` (Funktionen-unter-Test-Bereich) + neue Test-Suiten (Recompute, Save-Gate) |

**Bekannte Fakten (verifiziert):**
- `editor-app.js`: `validatePairs(log)` (Z. 952) macht sequentielles Pairing pro `nutzer|typ`, ignoriert `deleted`, gibt ein `Set` betroffener Einträge (offen/orphan/doppelt) zurück. `saveToCloud()` beginnt Z. 453 mit `if (!cloudFileUrl || !cloudDirty) return;` … `const creds = getCloudCreds(); if (!creds) return;`. `showToast` existiert. Kurzpaar/Auto-Stop-Review sind NICHT in `validatePairs` (nur in `buildValidationIssues`) → blockieren automatisch nicht.
- `tests/test_editor.html`: Harness `suite(name)`, `eq(desc, expected, actual)` (JSON-Vergleich), `ok(desc, bool)`. `validatePairs` ist dort 1:1 kopiert (ab Z. 98). Tests laufen inline im Script; `render()` setzt `#summary` auf `all-pass`/`has-fail`. Keine `recomputeDurations` vorhanden.
- Konvention: Funktionskörper von `recomputeDurations` muss in `editor-app.js` und `tests/test_editor.html` **identisch** sein.

**Testlauf:** `npm install` (einmal), dann `npm test` (headless, alle Suiten, Exit 0/1). Einzeln: `tests/test_editor.html` im Browser öffnen.

---

## Task 1: `recomputeDurations(log)` (reine Funktion, TDD)

**Files:**
- Modify: `tests/test_editor.html` (Funktionen-unter-Test-Bereich um Z. 80–120; neue Suite vor `render()`)
- Modify: `editor-app.js` (neue Funktion nahe `validatePairs`, ~Z. 976)

- [ ] **Step 1: Tests schreiben** — in `tests/test_editor.html`, unmittelbar **vor** dem abschließenden `render();`-Aufruf, eine neue Suite einfügen:

```js
suite('recomputeDurations – Dauer aus Struktur ableiten');
(() => {
  // einfaches Paar 08:00→11:30 = 3,5 h
  const l1 = recomputeDurations([
    { id: 1, nutzer: 'A', typ: 'verwaltung', aktion: 'start', zeitstempel: '2026-05-30T06:00:00.000Z' },
    { id: 2, nutzer: 'A', typ: 'verwaltung', aktion: 'stop',  zeitstempel: '2026-05-30T09:30:00.000Z', dauer_ms: 81300000 },
  ]);
  eq('einfaches Paar: dauer 3,5 h', 12600000, l1.find(e => e.id === 2).dauer_ms);

  // zwei Sessions am selben Tag → je korrekt sequentiell
  const l2 = recomputeDurations([
    { id: 1, nutzer: 'A', typ: 'wachdienst', aktion: 'start', zeitstempel: '2026-05-30T08:00:00.000Z' },
    { id: 2, nutzer: 'A', typ: 'wachdienst', aktion: 'stop',  zeitstempel: '2026-05-30T10:00:00.000Z', dauer_ms: 0 },
    { id: 3, nutzer: 'A', typ: 'wachdienst', aktion: 'start', zeitstempel: '2026-05-30T12:00:00.000Z' },
    { id: 4, nutzer: 'A', typ: 'wachdienst', aktion: 'stop',  zeitstempel: '2026-05-30T13:00:00.000Z', dauer_ms: 0 },
  ]);
  eq('Session 1: 2 h', 7200000, l2.find(e => e.id === 2).dauer_ms);
  eq('Session 2: 1 h', 3600000, l2.find(e => e.id === 4).dauer_ms);

  // Auto-Stop: dauer neu, auto/autoReason bleiben erhalten
  const l3 = recomputeDurations([
    { id: 1, nutzer: 'A', typ: 'wachdienst', aktion: 'start', zeitstempel: '2026-05-30T12:01:00.000Z' },
    { id: 2, nutzer: 'A', typ: 'wachdienst', aktion: 'stop',  zeitstempel: '2026-05-30T13:49:00.000Z', dauer_ms: 21600000, auto: true, autoReason: 'zeitfensterEnd' },
  ]);
  const a = l3.find(e => e.id === 2);
  eq('Auto-Stop dauer neu (1:48)', 6480000, a.dauer_ms);
  ok('Auto-Stop behält auto', a.auto === true);
  eq('Auto-Stop behält autoReason', 'zeitfensterEnd', a.autoReason);

  // gelöschter Start wird ignoriert → Paarung gegen den gültigen Start
  const l4 = recomputeDurations([
    { id: 1, nutzer: 'A', typ: 'sanitaetsdienst', aktion: 'start', zeitstempel: '2026-05-30T06:00:00.000Z', deleted: true },
    { id: 2, nutzer: 'A', typ: 'sanitaetsdienst', aktion: 'start', zeitstempel: '2026-05-30T09:00:00.000Z' },
    { id: 3, nutzer: 'A', typ: 'sanitaetsdienst', aktion: 'stop',  zeitstempel: '2026-05-30T11:00:00.000Z', dauer_ms: 99 },
  ]);
  eq('gelöschter Start ignoriert → 2 h', 7200000, l4.find(e => e.id === 3).dauer_ms);

  // Stop ohne Start bleibt unverändert (kein Crash)
  const l5 = recomputeDurations([
    { id: 1, nutzer: 'A', typ: 'helfer', aktion: 'stop', zeitstempel: '2026-05-30T11:00:00.000Z', dauer_ms: 555 },
  ]);
  eq('Orphan-Stop unverändert', 555, l5.find(e => e.id === 1).dauer_ms);

  // ändert das Eingabe-Array nicht (rein)
  const input = [
    { id: 1, nutzer: 'A', typ: 'verwaltung', aktion: 'start', zeitstempel: '2026-05-30T06:00:00.000Z' },
    { id: 2, nutzer: 'A', typ: 'verwaltung', aktion: 'stop',  zeitstempel: '2026-05-30T07:00:00.000Z', dauer_ms: 12345 },
  ];
  recomputeDurations(input);
  eq('Eingabe unverändert (rein)', 12345, input.find(e => e.id === 2).dauer_ms);
})();
```

- [ ] **Step 2: `recomputeDurations` in die Funktionen-unter-Test einfügen** — in `tests/test_editor.html` direkt **nach** `validatePairs` (dessen Block endet vor den Mutationen) diese Funktion ergänzen:

```js
function recomputeDurations(log) {
  const groups = {};
  for (const e of log) {
    if (e.deleted) continue;
    const k = `${e.nutzer}|${e.typ}`;
    (groups[k] = groups[k] || []).push(e);
  }
  const newDur = new Map();   // Original-Eintrag → neue dauer_ms
  for (const entries of Object.values(groups)) {
    const sorted = [...entries].sort((a, b) => new Date(a.zeitstempel) - new Date(b.zeitstempel));
    let openStart = null;
    for (const e of sorted) {
      if (e.aktion === 'start') {
        openStart = e;
      } else if (openStart) {
        newDur.set(e, new Date(e.zeitstempel).getTime() - new Date(openStart.zeitstempel).getTime());
        openStart = null;
      }
    }
  }
  return log.map(e => newDur.has(e) ? { ...e, dauer_ms: newDur.get(e) } : e);
}
```

- [ ] **Step 3: Test ausführen, grün erwarten**

Run: `npm test`
Expected: alle Suiten grün, inkl. „recomputeDurations – Dauer aus Struktur ableiten" (7 Checks). Exit 0.
(Strikt-TDD: Wer erst Step 1 ohne Step 2 ausführt, sieht die Suite rot mit `recomputeDurations is not defined` — dann Step 2 nachziehen.)

- [ ] **Step 4: `recomputeDurations` 1:1 in `editor-app.js` einfügen** — direkt nach `validatePairs` (endet ~Z. 976), byte-identischer Funktionskörper wie in Step 2:

```js
function recomputeDurations(log) {
  const groups = {};
  for (const e of log) {
    if (e.deleted) continue;
    const k = `${e.nutzer}|${e.typ}`;
    (groups[k] = groups[k] || []).push(e);
  }
  const newDur = new Map();   // Original-Eintrag → neue dauer_ms
  for (const entries of Object.values(groups)) {
    const sorted = [...entries].sort((a, b) => new Date(a.zeitstempel) - new Date(b.zeitstempel));
    let openStart = null;
    for (const e of sorted) {
      if (e.aktion === 'start') {
        openStart = e;
      } else if (openStart) {
        newDur.set(e, new Date(e.zeitstempel).getTime() - new Date(openStart.zeitstempel).getTime());
        openStart = null;
      }
    }
  }
  return log.map(e => newDur.has(e) ? { ...e, dauer_ms: newDur.get(e) } : e);
}
```

- [ ] **Step 5: Erneut testen + Commit**

Run: `npm test`
Expected: alle grün, Exit 0.

```bash
git add tests/test_editor.html editor-app.js
git commit -m "feat(editor): recomputeDurations – Dauer aus sequentiellem Pairing ableiten"
```

---

## Task 2: Save-Gate (`validatePairs`) — Verhalten festschreiben

**Files:**
- Modify: `tests/test_editor.html` (neue Suite vor `render()`)

> Sichert die Gate-Entscheidung ab: strukturelle Fehler blockieren, Kurzpaar/Auto-Stop-Review nicht. Nutzt das bereits in der Testdatei vorhandene `validatePairs`.

- [ ] **Step 1: Tests schreiben** — neue Suite vor `render();`:

```js
suite('Save-Gate – validatePairs blockiert nur strukturelle Fehler');
(() => {
  // sauberes Paar → keine Issues
  eq('sauberes Paar → 0', 0, validatePairs([
    { id: 1, nutzer: 'A', typ: 'verwaltung', aktion: 'start', zeitstempel: '2026-05-30T06:00:00.000Z' },
    { id: 2, nutzer: 'A', typ: 'verwaltung', aktion: 'stop',  zeitstempel: '2026-05-30T09:30:00.000Z', dauer_ms: 12600000 },
  ]).size);

  // offener Start → blockiert
  ok('offener Start → blockiert', validatePairs([
    { id: 1, nutzer: 'A', typ: 'verwaltung', aktion: 'start', zeitstempel: '2026-05-30T06:00:00.000Z' },
  ]).size > 0);

  // Orphan-Stop → blockiert
  ok('Orphan-Stop → blockiert', validatePairs([
    { id: 1, nutzer: 'A', typ: 'verwaltung', aktion: 'stop', zeitstempel: '2026-05-30T09:30:00.000Z', dauer_ms: 1 },
  ]).size > 0);

  // Doppel-Start → blockiert
  ok('Doppel-Start → blockiert', validatePairs([
    { id: 1, nutzer: 'A', typ: 'wachdienst', aktion: 'start', zeitstempel: '2026-05-30T08:00:00.000Z' },
    { id: 2, nutzer: 'A', typ: 'wachdienst', aktion: 'start', zeitstempel: '2026-05-30T09:00:00.000Z' },
    { id: 3, nutzer: 'A', typ: 'wachdienst', aktion: 'stop',  zeitstempel: '2026-05-30T10:00:00.000Z', dauer_ms: 1 },
  ]).size > 0);

  // verdächtig kurzes (aber vollständiges) Paar → KEINE Blockade
  eq('Kurzpaar (5 min) → 0', 0, validatePairs([
    { id: 1, nutzer: 'A', typ: 'helfer', aktion: 'start', zeitstempel: '2026-05-30T08:00:00.000Z' },
    { id: 2, nutzer: 'A', typ: 'helfer', aktion: 'stop',  zeitstempel: '2026-05-30T08:05:00.000Z', dauer_ms: 300000 },
  ]).size);

  // vollständiges Auto-Stop-Paar → KEINE Blockade
  eq('Auto-Stop-Paar → 0', 0, validatePairs([
    { id: 1, nutzer: 'A', typ: 'wachdienst', aktion: 'start', zeitstempel: '2026-05-30T08:00:00.000Z' },
    { id: 2, nutzer: 'A', typ: 'wachdienst', aktion: 'stop',  zeitstempel: '2026-05-30T10:00:00.000Z', dauer_ms: 7200000, auto: true, autoReason: 'zeitfensterEnd' },
  ]).size);
})();
```

- [ ] **Step 2: Test ausführen, grün erwarten**

Run: `npm test`
Expected: alle grün inkl. „Save-Gate – validatePairs blockiert nur strukturelle Fehler" (6 Checks). Exit 0.

- [ ] **Step 3: Commit**

```bash
git add tests/test_editor.html
git commit -m "test(editor): Save-Gate-Verhalten (validatePairs) festschreiben"
```

---

## Task 3: Gate + Recompute in `saveToCloud()` verdrahten

**Files:**
- Modify: `editor-app.js` (`saveToCloud`, Anfang ~Z. 453–456)

- [ ] **Step 1: Gate + Recompute einfügen** — in `editor-app.js` den Anfang von `saveToCloud()`

```js
async function saveToCloud() {
  if (!cloudFileUrl || !cloudDirty) return;
  const creds = getCloudCreds();
  if (!creds) return;
  const btn = document.getElementById('btn-cloud-save');
```

ändern zu (Gate + Recompute zwischen creds-Guard und `btn`):

```js
async function saveToCloud() {
  if (!cloudFileUrl || !cloudDirty) return;
  const creds = getCloudCreds();
  if (!creds) return;

  // Plausibilitäts-Gate: kein Speichern mit strukturell offenen Paaren
  const issues = validatePairs(logData.log);
  if (issues.size > 0) {
    activeTab = 'validation';
    renderAll();
    showToast(`Speichern blockiert: ${issues.size} offene/unvollständige Einträge – bitte erst im Validierungs-Tab beheben.`);
    return;
  }
  // dauer_ms aus aktuellem Struktur-Stand ableiten (Stop − zugehöriger Start)
  logData.log = recomputeDurations(logData.log);
  renderAll();

  const btn = document.getElementById('btn-cloud-save');
```

(Der restliche Body von `saveToCloud` — Timeout, 3-Way-Merge, PUT — bleibt unverändert. `validatePairs` und `recomputeDurations` sind beide im selben File definiert.)

- [ ] **Step 2: Keine Regression in den Editor-Tests**

Run: `npm test`
Expected: alle Suiten grün (die bestehenden Editor-Tests + die neuen aus Task 1/2), Exit 0.

- [ ] **Step 3: Manuelle Verifikation (Smoke) im Browser** — `editor.html` öffnen, eine PIF laden:
  1. Einen Tag mit offenem Start herstellen (Stop eines Paares löschen) → „☁ Speichern" muss **blockieren** (Toast + Validierungs-Tab), kein PUT.
  2. Den offenen Start ebenfalls löschen / Paar vervollständigen → „☁ Speichern" geht durch; eine zuvor falsche Dauer (z. B. künstlich auf 22 h gesetzt) wird nach dem Speichern als korrekte `Stop − Start`-Dauer angezeigt.

Expected: Blockade bei offenem Start; bei sauberem Stand korrektes Speichern mit neu berechneten Dauern.

- [ ] **Step 4: Commit**

```bash
git add editor-app.js
git commit -m "feat(editor): saveToCloud blockiert offene Paare + leitet Dauern neu ab"
```

---

## Task 4: Changelog + Release-Vorbereitung

**Files:**
- Modify: `CHANGELOG.md`

- [ ] **Step 1: Changelog-Eintrag ergänzen** — in `CHANGELOG.md` oben (nach der `---`-Zeile vor dem neuesten Release) einen neuen Abschnitt einfügen (Versionsnummer wird beim Release final gesetzt; Platzhalter `## [Unreleased]`):

```markdown
## [Unreleased]

### Geändert

- **Editor leitet Dauern beim Speichern ab** (`editor-app.js`): Beim „☁ Speichern"
  wird `dauer_ms` jedes Stops aus dem aktuellen Struktur-Stand neu berechnet
  (`Stop − zugehöriger Start`, sequentielles Pairing). Damit können gespeicherte
  Dauern nicht mehr im Widerspruch zu ihren Zeitstempeln stehen (z. B. nach
  Löschen/Hinzufügen/Verschieben von Einträgen oder bei Auto-Stops).
- **Striktes Plausibilitäts-Gate beim Speichern**: Offene Starts, Stops ohne Start
  und Doppel-Starts blockieren das Speichern (Hinweis + Sprung in den
  Validierungs-Tab). Verdächtig kurze Paare und Auto-Stop-Reviews bleiben reine
  Hinweise.
```

- [ ] **Step 2: Volltest grün**

Run: `npm test`
Expected: alle Suiten grün, Exit 0.

- [ ] **Step 3: Commit**

```bash
git add CHANGELOG.md
git commit -m "docs: Changelog für Editor Save-Recompute"
```

- [ ] **Step 4: Release (separat, vom Nutzer ausgelöst)** — Branch nach `main` mergen und über das Release-Skill `lifeguardclock-release` veröffentlichen (Versionsbump in `version.js` etc. macht das Skill). Nicht Teil der automatischen Ausführung.

---

## Self-Review (durchgeführt)

- **Spec-Abdeckung:** Kernprinzip abgeleitete `dauer_ms` → Task 1; Save-Gate strikt (offen/orphan/doppelt) → Task 2 (Verhalten) + Task 3 (Verdrahtung); Kurzpaar/Auto-Review nicht blockierend → Task 2 (explizite Checks); Andockpunkt `saveToCloud` vor Merge → Task 3; Altlasten-Korrektur beim nächsten Speichern → ergibt sich aus Task 1+3; Tests → Task 1/2; Release/Changelog → Task 4. Vollständig.
- **Platzhalter:** keine — alle Code-/Testschritte vollständig.
- **Konsistenz:** `recomputeDurations(log)`-Signatur und -Körper identisch in `tests/test_editor.html` (Task 1 Step 2) und `editor-app.js` (Task 1 Step 4); in `saveToCloud` (Task 3) aufgerufen. Gate nutzt durchgängig `validatePairs(logData.log).size`.
