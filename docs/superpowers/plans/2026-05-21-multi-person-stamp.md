# Multi-Person Stamp Feature Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the single-person text input in the editor's Add modal with a scrollable checkbox list, so stamp pairs and single entries can be created for multiple persons at once.

**Architecture:** Modify `modal-add` in `editor.html` to host a checkbox panel instead of a text input. Add `populatePersonsList()` to `editor-app.js` which builds the panel from `getKnownPersons()`. Update the confirm handler to iterate over all checked persons and call the existing `addPair()` / `addSingle()` once per person — both functions remain unchanged.

**Tech Stack:** Vanilla JS, HTML, no build step. Tests run by opening `tests/test_editor.html` directly in a browser.

---

## File Structure

| File | What changes |
|---|---|
| `editor.html` | Replace `<input id="add-nutzer">` form-row with checkbox panel + Alle/Keine buttons |
| `editor-app.js` | Add `populatePersonsList()`, update `openAddModal()`, update add-confirm handler, add 2 event listeners |
| `tests/test_editor.html` | Add `<div id="add-persons-list">` DOM stub, add `escHtml`, copy `populatePersonsList`, add Suite 16 + Suite 17 |

---

### Task 1: Write failing tests for `populatePersonsList` (Suite 16)

**Files:**
- Modify: `tests/test_editor.html`

- [ ] **Schritt 1: DOM-Stub `#add-persons-list` hinzufügen**

  In `tests/test_editor.html`, nach `<input id="inp-logical-day" type="hidden">` einfügen:

  ```html
  <div id="add-persons-list"></div>
  ```

- [ ] **Schritt 2: `escHtml` in den Script-Block einfügen**

  Direkt nach `<script>` (vor dem Test-Harness-Block), folgende Funktion einfügen:

  ```javascript
  function escHtml(s) {
    return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }
  ```

- [ ] **Schritt 3: Stub `populatePersonsList` einfügen**

  Im Abschnitt `// ─── Funktionen aus editor.html`, direkt nach der `getKnownPersons`-Funktion (ca. Zeile 175), einfügen:

  ```javascript
  function populatePersonsList() {} // stub – wird in Task 2 ersetzt
  ```

- [ ] **Schritt 4: Suite 16 vor `render()` einfügen**

  Direkt vor der letzten Zeile `render();` einfügen:

  ```javascript
  // ─── Suite 16 – populatePersonsList ──────────────────────────────────────────
  suite('Suite 16 – populatePersonsList');

  // 16-1: kein Filter → alle Checkboxen abgehakt
  (() => {
    filterPerson = null;
    initLogData([
      makeEntry(1, 'Anna', 'anwesenheit', 'start', TS08),
      makeEntry(2, 'Ben',  'anwesenheit', 'start', TS08),
    ]);
    populatePersonsList();
    const boxes = [...document.querySelectorAll('#add-persons-list input[type=checkbox]')];
    eq('16-1: kein Filter → 2 Checkboxen', 2, boxes.length);
    ok('16-1: Anna nicht angehakt', !boxes[0].checked);
    ok('16-1: Ben nicht angehakt',  !boxes[1].checked);
  })();

  // 16-2: Filter = 'Anna' → Anna angehakt, Ben nicht
  (() => {
    filterPerson = 'Anna';
    initLogData([
      makeEntry(1, 'Anna', 'anwesenheit', 'start', TS08),
      makeEntry(2, 'Ben',  'anwesenheit', 'start', TS08),
    ]);
    populatePersonsList();
    const boxes = [...document.querySelectorAll('#add-persons-list input[type=checkbox]')];
    eq('16-2: Filter Anna → 2 Checkboxen', 2, boxes.length);
    ok('16-2: Anna angehakt',      boxes[0].checked);
    ok('16-2: Ben nicht angehakt', !boxes[1].checked);
    filterPerson = null;
  })();

  // 16-3: leerer Log → kein Checkbox-Element
  (() => {
    filterPerson = null;
    initLogData([]);
    populatePersonsList();
    const boxes = document.querySelectorAll('#add-persons-list input[type=checkbox]');
    eq('16-3: leerer Log → 0 Checkboxen', 0, boxes.length);
  })();

  // 16-4: value-Attribut entspricht Personenname
  (() => {
    filterPerson = null;
    initLogData([makeEntry(1, 'Clara', 'anwesenheit', 'start', TS08)]);
    populatePersonsList();
    const box = document.querySelector('#add-persons-list input[type=checkbox]');
    eq('16-4: Checkbox value = Personenname', 'Clara', box?.value);
  })();

  // 16-5: Namen alphabetisch sortiert
  (() => {
    filterPerson = null;
    initLogData([
      makeEntry(1, 'Zara',  'anwesenheit', 'start', TS08),
      makeEntry(2, 'Aaron', 'anwesenheit', 'start', TS08),
    ]);
    populatePersonsList();
    const boxes = [...document.querySelectorAll('#add-persons-list input[type=checkbox]')];
    eq('16-5: erster Name alphabetisch = Aaron', 'Aaron', boxes[0]?.value);
    eq('16-5: zweiter Name alphabetisch = Zara',  'Zara',  boxes[1]?.value);
  })();
  ```

- [ ] **Schritt 5: `tests/test_editor.html` im Browser öffnen**

  Erwartetes Ergebnis: Suite 16 zeigt **5 fehlgeschlagene Tests** (der Stub ist leer, nichts wird gerendert).

---

### Task 2: `populatePersonsList` implementieren und in Testdatei einsetzen

**Files:**
- Modify: `editor-app.js` (nach `updateDatalist`)
- Modify: `tests/test_editor.html` (Stub ersetzen)

- [ ] **Schritt 1: Funktion in `editor-app.js` nach `updateDatalist()` einfügen**

  Direkt nach dem Ende der `updateDatalist`-Funktion (Zeile ~207) einfügen:

  ```javascript
  function populatePersonsList() {
    const persons = getKnownPersons();
    const container = document.getElementById('add-persons-list');
    container.innerHTML = persons.map(name => {
      const checked = filterPerson === name ? ' checked' : '';
      return `<label style="display:flex;gap:8px;align-items:center;cursor:pointer;font-size:13px">
        <input type="checkbox" value="${escHtml(name)}"${checked}>
        ${escHtml(name)}
      </label>`;
    }).join('');
  }
  ```

- [ ] **Schritt 2: Stub in `tests/test_editor.html` durch echte Implementierung ersetzen**

  Den Stub `function populatePersonsList() {}` ersetzen durch die identische Implementierung wie in Schritt 1 — inklusive `escHtml`-Aufruf. (Das `document.getElementById` funktioniert im Test-Kontext, weil `<div id="add-persons-list">` im DOM vorhanden ist.)

  ```javascript
  function populatePersonsList() {
    const persons = getKnownPersons();
    const container = document.getElementById('add-persons-list');
    container.innerHTML = persons.map(name => {
      const checked = filterPerson === name ? ' checked' : '';
      return `<label style="display:flex;gap:8px;align-items:center;cursor:pointer;font-size:13px">
        <input type="checkbox" value="${escHtml(name)}"${checked}>
        ${escHtml(name)}
      </label>`;
    }).join('');
  }
  ```

- [ ] **Schritt 3: `tests/test_editor.html` im Browser öffnen**

  Erwartetes Ergebnis: Suite 16 zeigt **5 bestandene Tests**, alle anderen Suiten weiterhin grün.

---

### Task 3: `editor.html` – Personen-Formular-Zeile ersetzen

**Files:**
- Modify: `editor.html`

- [ ] **Schritt 1: `<div class="form-row">` mit `<input id="add-nutzer">` finden und ersetzen**

  Aktueller Code (ca. Zeile 337–340):

  ```html
  <div class="form-row">
    <label>Person</label>
    <input id="add-nutzer" list="known-persons-list" placeholder="Name...">
  </div>
  ```

  Ersetzen durch:

  ```html
  <div class="form-row">
    <label>Personen</label>
    <div style="display:flex;gap:6px;margin-bottom:4px">
      <button type="button" class="btn btn-sm" id="add-select-all">Alle</button>
      <button type="button" class="btn btn-sm" id="add-select-none">Keine</button>
    </div>
    <div id="add-persons-list" style="max-height:160px;overflow-y:auto;background:var(--bg3);border:1px solid var(--border);border-radius:8px;padding:6px 10px;display:flex;flex-direction:column;gap:4px;"></div>
  </div>
  ```

  Der `<datalist id="known-persons-list">` bleibt unverändert im DOM (wird von Inline-Edit-Zeilen weiterverwendet).

---

### Task 4: `openAddModal()` in `editor-app.js` aktualisieren

**Files:**
- Modify: `editor-app.js`

- [ ] **Schritt 1: `add-nutzer`-Zuweisung durch `populatePersonsList()` ersetzen**

  In `openAddModal()` (ca. Zeile 1630) folgende Zeile:

  ```javascript
  document.getElementById('add-nutzer').value  = filterPerson || '';
  ```

  Ersetzen durch:

  ```javascript
  populatePersonsList();
  ```

---

### Task 5: Add-Confirm-Handler in `editor-app.js` aktualisieren

**Files:**
- Modify: `editor-app.js`

- [ ] **Schritt 1: Gesamten `add-confirm`-Listener ersetzen**

  Den bestehenden Event-Listener (ca. Zeile 1853–1872):

  ```javascript
  document.getElementById('add-confirm').addEventListener('click', () => {
    const nutzer = document.getElementById('add-nutzer').value.trim();
    const typ    = document.getElementById('add-typ').value;
    if (!nutzer) { showToast('Bitte Person eingeben.'); return; }
    if (addMode === 'single') {
      const aktion = document.getElementById('add-aktion').value;
      const ts     = document.getElementById('add-ts').value;
      if (!ts) { showToast('Bitte Zeitpunkt ausfüllen.'); return; }
      document.getElementById('modal-add').close();
      addSingle(nutzer, typ, aktion, localInputToIso(ts));
    } else {
      const von = document.getElementById('add-von').value;
      const bis = document.getElementById('add-bis').value;
      if (!von || !bis) { showToast('Bitte Von und Bis ausfüllen.'); return; }
      const ms = new Date(bis) - new Date(von);
      if (ms <= 0) { showToast('Bis muss nach Von liegen.'); return; }
      document.getElementById('modal-add').close();
      addPair(nutzer, typ, localInputToIso(von), localInputToIso(bis));
    }
  });
  ```

  Vollständig ersetzen durch:

  ```javascript
  document.getElementById('add-confirm').addEventListener('click', () => {
    const checked = [...document.querySelectorAll('#add-persons-list input[type=checkbox]:checked')]
      .map(cb => cb.value);
    const typ = document.getElementById('add-typ').value;
    if (checked.length === 0) { showToast('Bitte mindestens eine Person auswählen.'); return; }
    if (addMode === 'single') {
      const aktion = document.getElementById('add-aktion').value;
      const ts     = document.getElementById('add-ts').value;
      if (!ts) { showToast('Bitte Zeitpunkt ausfüllen.'); return; }
      document.getElementById('modal-add').close();
      for (const nutzer of checked) addSingle(nutzer, typ, aktion, localInputToIso(ts));
    } else {
      const von = document.getElementById('add-von').value;
      const bis = document.getElementById('add-bis').value;
      if (!von || !bis) { showToast('Bitte Von und Bis ausfüllen.'); return; }
      const ms = new Date(bis) - new Date(von);
      if (ms <= 0) { showToast('Bis muss nach Von liegen.'); return; }
      document.getElementById('modal-add').close();
      for (const nutzer of checked) addPair(nutzer, typ, localInputToIso(von), localInputToIso(bis));
    }
    if (checked.length > 1) showToast(`${checked.length} Personen hinzugefügt`);
  });
  ```

---

### Task 6: Alle/Keine-Event-Listener in `editor-app.js` hinzufügen

**Files:**
- Modify: `editor-app.js`

- [ ] **Schritt 1: Zwei Listener nach den add-modal-Listenern einfügen**

  Direkt nach `document.getElementById('add-cancel').addEventListener(...)` (ca. Zeile 1851) einfügen:

  ```javascript
  document.getElementById('add-select-all').addEventListener('click', () => {
    document.querySelectorAll('#add-persons-list input[type=checkbox]')
      .forEach(cb => cb.checked = true);
  });
  document.getElementById('add-select-none').addEventListener('click', () => {
    document.querySelectorAll('#add-persons-list input[type=checkbox]')
      .forEach(cb => cb.checked = false);
  });
  ```

---

### Task 7: Suite 17 ergänzen, alle Tests prüfen, committen

**Files:**
- Modify: `tests/test_editor.html`

- [ ] **Schritt 1: Suite 17 vor `render()` einfügen** (direkt nach Suite 16)

  ```javascript
  // ─── Suite 17 – Multi-Person addPair Regression ───────────────────────────────
  suite('Suite 17 – Multi-Person addPair');

  // 17-1: addPair für 3 Personen → 6 Einträge
  (() => {
    initLogData([]);
    for (const nutzer of ['Anna', 'Ben', 'Clara'])
      addPair(nutzer, 'anwesenheit', TS08, TS12);
    eq('17-1: 3 Personen → 6 Einträge', 6, logData.log.length);
  })();

  // 17-2: alle Personen im Log vorhanden
  (() => {
    initLogData([]);
    for (const nutzer of ['Anna', 'Ben', 'Clara'])
      addPair(nutzer, 'anwesenheit', TS08, TS12);
    const nutzerSet = new Set(logData.log.map(e => e.nutzer));
    ok('17-2: Anna im Log',  nutzerSet.has('Anna'));
    ok('17-2: Ben im Log',   nutzerSet.has('Ben'));
    ok('17-2: Clara im Log', nutzerSet.has('Clara'));
  })();

  // 17-3: keine Validierungsfehler nach Multi-addPair
  (() => {
    initLogData([]);
    for (const nutzer of ['Anna', 'Ben'])
      addPair(nutzer, 'anwesenheit', TS08, TS12);
    const issues = validatePairs(logData.log);
    eq('17-3: alle Paare vollständig', 0, issues.size);
  })();

  // 17-4: dauer_ms korrekt berechnet pro Person
  (() => {
    initLogData([]);
    addPair('Anna', 'anwesenheit', TS08, TS12);
    addPair('Ben',  'anwesenheit', TS08, TS12);
    const stops = logData.log.filter(e => e.aktion === 'stop');
    ok('17-4: Anna dauer_ms = H4', stops.find(e => e.nutzer === 'Anna')?.dauer_ms === H4);
    ok('17-4: Ben dauer_ms = H4',  stops.find(e => e.nutzer === 'Ben')?.dauer_ms  === H4);
  })();

  // 17-5: jede Person hat eigenen Undo-Schritt (histIdx wächst um Anzahl Personen)
  (() => {
    initLogData([]);
    const idxBefore = histIdx;
    for (const nutzer of ['Anna', 'Ben', 'Clara'])
      addPair(nutzer, 'anwesenheit', TS08, TS12);
    eq('17-5: histIdx += 3 (3 Undo-Schritte)', idxBefore + 3, histIdx);
  })();
  ```

- [ ] **Schritt 2: `tests/test_editor.html` im Browser öffnen**

  Erwartetes Ergebnis: **Alle Tests bestanden** — Suite 16 (5 Tests) und Suite 17 (9 Tests) grün, alle bestehenden Suiten weiterhin grün.

- [ ] **Schritt 3: Committen**

  ```bash
  git add editor.html editor-app.js tests/test_editor.html
  git commit -m "feat: multi-person stamp selection in add modal"
  ```

---

## Self-Review

**Spec coverage:**
- ✓ Scrollbares Checkbox-Panel (Task 3)
- ✓ Alle/Keine-Buttons (Task 3, Task 6)
- ✓ Pre-check: gefilterte Person / sonst keine (Task 2 `populatePersonsList`)
- ✓ Beide Modi: Paar + Einzeleintrag (Task 5)
- ✓ Validierung: mindestens eine Person (Task 5)
- ✓ Toast: `N Personen hinzugefügt` bei > 1 Person (Task 5)
- ✓ `addPair`/`addSingle` unverändert (kein Task ändert sie)
- ✓ `datalist` bleibt im DOM (Task 3)

**Placeholder-Scan:** Kein TBD, kein TODO, alle Code-Blöcke vollständig.

**Type consistency:** `populatePersonsList()` ohne Parameter in Task 2, 4 und 6 überall konsistent. `checked` Array aus `querySelectorAll` konsistent in Task 5.
