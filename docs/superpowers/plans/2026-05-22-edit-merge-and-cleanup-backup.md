# Edit-Merge mit updatedAt + Cleanup-Backup Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** (a) Editor-Korrekturen propagieren über Tablets via neuem `updatedAt`-Feld; (b) Monatsbereinigung sichert PIFs vor dem Schreiben in ein Cloud-Backup und kann bei Fehler automatisch zurückrollen.

**Architecture:** Neues optionales `updatedAt`-ISO-Feld pro Eintrag. Editor setzt es bei jeder In-Place-Mutation via `markEntryUpdated()`-Helper. `mergeUserEntries` ersetzt lokale Einträge wenn Cloud-`updatedAt` lexikographisch größer. Cleanup schreibt vor jedem Lauf ein Snapshot aller PIFs als `cleanup_backups/lgc_backup_YYYYMMDD_HHMMSS.json` und rollt bei Fehler auf den Backup-Stand zurück (überschreibt mit neuer `davPutJsonForce`-Hilfsfunktion ohne ETag-Check).

**Tech Stack:** Vanilla JS, WebDAV/Nextcloud (PUT/DELETE/MKCOL), browser-based HTML test runner.

---

## File Map

| File | Change |
|---|---|
| `lifeguardclock.js` | `mergeUserEntries`: neue Logik mit updatedAt; `davPutJsonForce`: neue Helper-Variante |
| `editor-app.js` | `markEntryUpdated`-Helper neu; 4 Mutations-Stellen markieren; `davPutJsonForce` neu; Cleanup-Backup + Rollback in `runMonthCleanupCloud` |
| `tests/test_LifeguardClock.html` | Simplifizierten `mergeUserEntries`-Copy aktualisieren; 7 neue Tests |

---

## Context for the Implementer

**Data model:** Log entries are plain objects `{ id, nutzer, typ, aktion, zeitstempel, dauer_ms?, ... }`. The new optional field is `updatedAt` (ISO timestamp string). Only the editor sets it. Tablets pass it through unchanged.

**Production `mergeUserEntries` location:** `lifeguardclock.js` lines 1626-1648 — wrapped with normalization and cutoff logic.

**Test file's simplified `mergeUserEntries`:** `tests/test_LifeguardClock.html` lines 2274-2283 — no normalization, no cutoff, uses `getLog()`/`saveLog()` stubs directly. Tests run against THIS version.

**Editor entry mutation sites (where `updatedAt` must be set):**
1. `editor-app.js:1068-1077` — `applyOrphanStopFix` modifies `stopInCache.dauer_ms` of existing stop entry
2. `editor-app.js:1088-1100` — `applyShortPairFix` modifies `startInCache.zeitstempel` + `stopInCache.zeitstempel` + `stopInCache.dauer_ms`
3. `editor-app.js:1560-1581` — modal edit handler (inside `commit()`) modifies `e.nutzer/typ/aktion/zeitstempel/dauer_ms` AND recalculates paired stop's `dauer_ms`
4. (Cases 1-3 cover everything; no other sites mutate existing entries.)

**Cleanup function location after Task 4 of v1.2.6:** `editor-app.js:628-729` — has ETag capture (`pifEtags`) and sequential PUT loop. Backup logic inserts BEFORE the analysis/PUT phases.

**Existing global helpers usable from cleanup:**
- `cloudDavBase(creds)`, `cloudAuth(creds)`, `cloudHeaders(cfg)` (lifeguardclock.js only)
- `davPutJsonWithEtag(url, content, etag, ...)` (added in v1.2.6, in both files)
- `pifPutWithMerge(...)` (in both files)
- `showToast(msg)`
- `IS_PROXY` (editor.html context)
- `buildPifOutput(pif)` in editor-app.js (adds `exported` + `count`)

**WebDAV semantics:**
- `MKCOL` creates a collection (folder). Idempotent on Nextcloud (returns 405/409 if exists; we `.catch(() => {})`).
- `PUT` without If-Match/If-None-Match: unconditional overwrite. **This is what `davPutJsonForce` does** — used by rollback.
- `DELETE`: removes file. We use it to delete `newPifs` on rollback (they didn't exist before cleanup).

---

## Task 1: `markEntryUpdated` helper + apply at editor mutation sites

**Files:**
- Modify: `editor-app.js` — add helper near other small helpers (~after `buildPifOutput`); call at 4 mutation sites

- [ ] **Step 1: Add `markEntryUpdated` helper in `editor-app.js`**

Find `function buildPifOutput(pif)` at `editor-app.js:154-157` and insert this block IMMEDIATELY AFTER its closing `}`:

```js
// Marks an existing entry as modified by the editor.
// The merge logic in lifeguardclock.js's mergeUserEntries uses this field
// to decide whether a cloud-side entry should replace the local copy on tablets.
function markEntryUpdated(entry) {
  entry.updatedAt = new Date().toISOString();
}
```

- [ ] **Step 2: Apply `markEntryUpdated` in `applyOrphanStopFix`**

Find `editor-app.js:1068-1077`:

```js
function applyOrphanStopFix(issue, startIso) {
  validationPifCache[issue.pifHref].entries.push({
    id: genId(), nutzer: issue.person, typ: issue.logType,
    aktion: 'start', zeitstempel: startIso,
  });
  const stopInCache = validationPifCache[issue.pifHref].entries.find(
    e => String(e.id) === String(issue.mainEntry.id)
  );
  if (stopInCache) stopInCache.dauer_ms = new Date(stopInCache.zeitstempel) - new Date(startIso);
}
```

Replace the last line (`if (stopInCache) stopInCache.dauer_ms = ...`) with:

```js
  if (stopInCache) {
    stopInCache.dauer_ms = new Date(stopInCache.zeitstempel) - new Date(startIso);
    markEntryUpdated(stopInCache);
  }
```

(The newly-pushed start entry does NOT get `updatedAt` — it's a brand-new entry with its own id, not a modification of an existing one.)

- [ ] **Step 3: Apply `markEntryUpdated` in `applyShortPairFix`**

Find `editor-app.js:1088-1101`:

```js
function applyShortPairFix(issue, newStartIso, newStopIso) {
  const [start, stop] = issue.entries;
  const startInCache = validationPifCache[start.pifHref].entries.find(
    e => String(e.id) === String(start.id)
  );
  const stopInCache = validationPifCache[stop.pifHref].entries.find(
    e => String(e.id) === String(stop.id)
  );
  if (startInCache) startInCache.zeitstempel = newStartIso;
  if (stopInCache) {
    stopInCache.zeitstempel = newStopIso;
    stopInCache.dauer_ms = new Date(newStopIso) - new Date(newStartIso);
  }
}
```

Replace the last 4 modification lines with:

```js
  if (startInCache) {
    startInCache.zeitstempel = newStartIso;
    markEntryUpdated(startInCache);
  }
  if (stopInCache) {
    stopInCache.zeitstempel = newStopIso;
    stopInCache.dauer_ms = new Date(newStopIso) - new Date(newStartIso);
    markEntryUpdated(stopInCache);
  }
```

- [ ] **Step 4: Apply `markEntryUpdated` in the modal edit handler**

Find `editor-app.js:1560-1581`. The function body is:

```js
  commit(() => {
    const e = getEntryById(id);
    if (!e) return;
    e.nutzer = nutzer; e.typ = typ; e.aktion = aktion; e.zeitstempel = zeitstempel;
    if (aktion === 'stop') {
      const paired = findPairedStart(e);
      if (paired) {
        const dur = new Date(e.zeitstempel) - new Date(paired.zeitstempel);
        e.dauer_ms = dur;
      } else {
        delete e.dauer_ms;
      }
    } else {
      delete e.dauer_ms;
      // Recalc paired stop
      const stop = findNextPairedStop(e);
      if (stop) {
        const dur = new Date(stop.zeitstempel) - new Date(zeitstempel);
        stop.dauer_ms = dur;
      }
    }
  });
```

Replace with (two `markEntryUpdated` calls: one for the entry being edited, one for the paired stop if its `dauer_ms` was recalculated):

```js
  commit(() => {
    const e = getEntryById(id);
    if (!e) return;
    e.nutzer = nutzer; e.typ = typ; e.aktion = aktion; e.zeitstempel = zeitstempel;
    if (aktion === 'stop') {
      const paired = findPairedStart(e);
      if (paired) {
        const dur = new Date(e.zeitstempel) - new Date(paired.zeitstempel);
        e.dauer_ms = dur;
      } else {
        delete e.dauer_ms;
      }
    } else {
      delete e.dauer_ms;
      // Recalc paired stop
      const stop = findNextPairedStop(e);
      if (stop) {
        const dur = new Date(stop.zeitstempel) - new Date(zeitstempel);
        stop.dauer_ms = dur;
        markEntryUpdated(stop);
      }
    }
    markEntryUpdated(e);
  });
```

- [ ] **Step 5: Verify the changes manually**

Open `editor-app.js`, search for `markEntryUpdated`. There must be exactly:
- 1 function definition (after `buildPifOutput`)
- 4 call sites: in `applyOrphanStopFix`, `applyShortPairFix` (two: one for start, one for stop), and the modal edit (two: one for the entry, one for the paired stop)

Total: 1 def + 5 call sites = 6 occurrences of the word `markEntryUpdated`.

- [ ] **Step 6: Commit**

```bash
git add editor-app.js
git commit -m "feat: editor sets updatedAt on in-place entry mutations"
```

---

## Task 2: `mergeUserEntries` updatedAt-aware logic + tests

**Files:**
- Modify: `lifeguardclock.js:1626-1648` — rewrite `mergeUserEntries`
- Modify: `tests/test_LifeguardClock.html` — update simplified copy AND add 7 new tests

- [ ] **Step 1: Update the simplified copy in `tests/test_LifeguardClock.html`**

Find lines 2273-2283:

```js
// 1:1 aus LifeguardClock.html
function mergeUserEntries(cloudEntries) {
  if (!Array.isArray(cloudEntries) || !cloudEntries.length) return false;
  const log = getLog();
  const existingIds = new Set(log.map(e => String(e.id)));
  const newEntries = cloudEntries.filter(e => !existingIds.has(String(e.id)));
  if (!newEntries.length) return false;
  const merged = [...log, ...newEntries].sort(compareLogEntries);
  saveLog(merged);
  return true;
}
```

Replace with:

```js
// 1:1 aus LifeguardClock.html (vereinfacht – ohne Normalisierung/Cutoff)
function mergeUserEntries(cloudEntries) {
  if (!Array.isArray(cloudEntries) || !cloudEntries.length) return false;
  const log = getLog();
  const localById = new Map(log.map(e => [String(e.id), e]));
  let updatedCount = 0;
  const newEntries = [];
  for (const ce of cloudEntries) {
    const local = localById.get(String(ce.id));
    if (!local) {
      newEntries.push(ce);
      continue;
    }
    if (ce.updatedAt && (!local.updatedAt || ce.updatedAt > local.updatedAt)) {
      Object.assign(local, ce);
      updatedCount++;
    }
  }
  if (!newEntries.length && updatedCount === 0) return false;
  const merged = newEntries.length
    ? [...log, ...newEntries].sort(compareLogEntries)
    : log;
  saveLog(merged);
  return true;
}
```

- [ ] **Step 2: Add the new test suite in `tests/test_LifeguardClock.html`**

Find the existing `mergeUserEntries` test suite. The last test in it is "Einträge werden nach Zeitstempel sortiert gespeichert" at lines 2336-2344. Insert the following block IMMEDIATELY AFTER its closing `});` (so it sits before the `/* ══ Suite 35 – getUsers() ══ */` block starting at line 2346):

```js
/* ══════════════════════════════════════════════════════════════
   mergeUserEntries – updatedAt-Logik
══════════════════════════════════════════════════════════════ */
suite('mergeUserEntries (updatedAt)');

await test('Cloud-Eintrag mit neuerem updatedAt ersetzt lokalen', () => {
  resetStore();
  saveLog([{ id: 1, nutzer: 'Max', typ: 'wachdienst', aktion: 'start',
             zeitstempel: '2026-05-01T08:00:00.000Z', updatedAt: '2026-05-01T08:00:00.000Z' }]);
  const changed = mergeUserEntries([
    { id: 1, nutzer: 'Max', typ: 'wachdienst', aktion: 'start',
      zeitstempel: '2026-05-01T08:30:00.000Z', updatedAt: '2026-05-02T10:00:00.000Z' },
  ]);
  assert(changed, 'soll true zurückgeben');
  const log = getLog();
  assertEqual(log.length, 1, 'Log hat weiterhin 1 Eintrag');
  assertEqual(log[0].zeitstempel, '2026-05-01T08:30:00.000Z', 'Zeitstempel wurde ersetzt');
  resetStore();
});

await test('Cloud ohne updatedAt, lokal ohne → lokal bleibt (Status quo)', () => {
  resetStore();
  saveLog([{ id: 1, nutzer: 'Max', typ: 'wachdienst', aktion: 'start',
             zeitstempel: '2026-05-01T08:00:00.000Z' }]);
  const changed = mergeUserEntries([
    { id: 1, nutzer: 'Max', typ: 'wachdienst', aktion: 'start',
      zeitstempel: '2026-05-01T08:30:00.000Z' },
  ]);
  assert(!changed, 'soll false zurückgeben');
  assertEqual(getLog()[0].zeitstempel, '2026-05-01T08:00:00.000Z', 'lokal unverändert');
  resetStore();
});

await test('Cloud ohne updatedAt, lokal mit → lokal bleibt (Editor war später)', () => {
  resetStore();
  saveLog([{ id: 1, nutzer: 'Max', typ: 'wachdienst', aktion: 'start',
             zeitstempel: '2026-05-01T09:00:00.000Z', updatedAt: '2026-05-02T10:00:00.000Z' }]);
  const changed = mergeUserEntries([
    { id: 1, nutzer: 'Max', typ: 'wachdienst', aktion: 'start',
      zeitstempel: '2026-05-01T08:00:00.000Z' },
  ]);
  assert(!changed, 'soll false zurückgeben');
  assertEqual(getLog()[0].zeitstempel, '2026-05-01T09:00:00.000Z', 'lokale Edit bleibt erhalten');
  resetStore();
});

await test('Beide haben updatedAt, Cloud älter → lokal bleibt', () => {
  resetStore();
  saveLog([{ id: 1, nutzer: 'Max', typ: 'wachdienst', aktion: 'start',
             zeitstempel: '2026-05-01T09:00:00.000Z', updatedAt: '2026-05-03T10:00:00.000Z' }]);
  const changed = mergeUserEntries([
    { id: 1, nutzer: 'Max', typ: 'wachdienst', aktion: 'start',
      zeitstempel: '2026-05-01T08:00:00.000Z', updatedAt: '2026-05-02T10:00:00.000Z' },
  ]);
  assert(!changed, 'soll false zurückgeben');
  assertEqual(getLog()[0].zeitstempel, '2026-05-01T09:00:00.000Z', 'neuere lokale updatedAt gewinnt');
  resetStore();
});

await test('Beide haben gleiches updatedAt → idempotent, lokal bleibt', () => {
  resetStore();
  saveLog([{ id: 1, nutzer: 'Max', typ: 'wachdienst', aktion: 'start',
             zeitstempel: '2026-05-01T09:00:00.000Z', updatedAt: '2026-05-02T10:00:00.000Z' }]);
  const changed = mergeUserEntries([
    { id: 1, nutzer: 'Max', typ: 'wachdienst', aktion: 'start',
      zeitstempel: '2026-05-01T08:00:00.000Z', updatedAt: '2026-05-02T10:00:00.000Z' },
  ]);
  assert(!changed, 'soll false zurückgeben (idempotent)');
  assertEqual(getLog()[0].zeitstempel, '2026-05-01T09:00:00.000Z', 'lokal unverändert');
  resetStore();
});

await test('Neue ID aus Cloud → angehängt wie bisher', () => {
  resetStore();
  saveLog([{ id: 1, nutzer: 'Max', typ: 'wachdienst', aktion: 'start',
             zeitstempel: '2026-05-01T08:00:00.000Z' }]);
  const changed = mergeUserEntries([
    { id: 2, nutzer: 'Max', typ: 'wachdienst', aktion: 'stop',
      zeitstempel: '2026-05-01T10:00:00.000Z', updatedAt: '2026-05-02T10:00:00.000Z' },
  ]);
  assert(changed, 'soll true zurückgeben');
  assertEqual(getLog().length, 2, 'neuer Eintrag wurde angehängt');
  resetStore();
});

await test('Mischung: neu + updated + unverändert → korrekt', () => {
  resetStore();
  saveLog([
    { id: 1, nutzer: 'Max', typ: 'wachdienst',  aktion: 'start',
      zeitstempel: '2026-05-01T08:00:00.000Z' },
    { id: 2, nutzer: 'Max', typ: 'anwesenheit', aktion: 'start',
      zeitstempel: '2026-05-01T09:00:00.000Z', updatedAt: '2026-05-02T10:00:00.000Z' },
    { id: 3, nutzer: 'Max', typ: 'wachdienst',  aktion: 'stop',
      zeitstempel: '2026-05-01T10:00:00.000Z' },
  ]);
  const changed = mergeUserEntries([
    { id: 1, nutzer: 'Max', typ: 'wachdienst',  aktion: 'start',
      zeitstempel: '2026-05-01T08:15:00.000Z', updatedAt: '2026-05-03T11:00:00.000Z' },  // soll updaten
    { id: 2, nutzer: 'Max', typ: 'anwesenheit', aktion: 'start',
      zeitstempel: '2026-05-01T08:30:00.000Z', updatedAt: '2026-05-01T10:00:00.000Z' },  // älter, soll lokal lassen
    { id: 4, nutzer: 'Anna', typ: 'wachdienst', aktion: 'start',
      zeitstempel: '2026-05-02T08:00:00.000Z' },  // neu, soll angehängt
  ]);
  assert(changed, 'soll true zurückgeben');
  const log = getLog();
  assertEqual(log.length, 4, 'eine neue ID → 4 Einträge total');
  const e1 = log.find(e => e.id === 1);
  const e2 = log.find(e => e.id === 2);
  assertEqual(e1.zeitstempel, '2026-05-01T08:15:00.000Z', 'id 1 wurde aktualisiert');
  assertEqual(e2.zeitstempel, '2026-05-01T09:00:00.000Z', 'id 2 blieb wegen neuerer lokaler updatedAt');
});
```

- [ ] **Step 3: Open `tests/test_LifeguardClock.html` in browser**

Verify: new suite `mergeUserEntries (updatedAt)` shows 7 ✓ tests. All prior suites still green.

- [ ] **Step 4: Update production `mergeUserEntries` in `lifeguardclock.js`**

Find `lifeguardclock.js:1626-1648`:

```js
function mergeUserEntries(cloudEntries) {
  if (!Array.isArray(cloudEntries) || !cloudEntries.length) return false;
  const _cutoff = CONFIG.logStartDate;
  const localLog = normalizeImportedEntries(getLog());
  const importedLog = normalizeImportedEntries(
    _cutoff ? cloudEntries.filter(e => !e.zeitstempel || e.zeitstempel >= _cutoff) : cloudEntries
  );
  if (localLog.normalizedCount) {
    console.warn(`Lokales Log normalisiert: ${localLog.normalizedCount} Einträge ohne id.`);
  }
  if (importedLog.normalizedCount) {
    console.warn(`Cloud-PIF normalisiert: ${importedLog.normalizedCount} Einträge ohne id.`);
  }
  const existingIds = new Set(localLog.entries.map(e => String(e.id)));
  const newEntries = importedLog.entries.filter(e => !existingIds.has(String(e.id)));
  const base = newEntries.length
    ? [...localLog.entries, ...newEntries].sort(compareLogEntries)
    : localLog.entries;
  const changed = localLog.normalizedCount > 0 || newEntries.length > 0;
  if (!changed) return false;
  saveLog(base);
  return true;
}
```

Replace the entire function with:

```js
function mergeUserEntries(cloudEntries) {
  if (!Array.isArray(cloudEntries) || !cloudEntries.length) return false;
  const _cutoff = CONFIG.logStartDate;
  const localLog = normalizeImportedEntries(getLog());
  const importedLog = normalizeImportedEntries(
    _cutoff ? cloudEntries.filter(e => !e.zeitstempel || e.zeitstempel >= _cutoff) : cloudEntries
  );
  if (localLog.normalizedCount) {
    console.warn(`Lokales Log normalisiert: ${localLog.normalizedCount} Einträge ohne id.`);
  }
  if (importedLog.normalizedCount) {
    console.warn(`Cloud-PIF normalisiert: ${importedLog.normalizedCount} Einträge ohne id.`);
  }
  const localById = new Map(localLog.entries.map(e => [String(e.id), e]));
  let updatedCount = 0;
  const newEntries = [];
  for (const ce of importedLog.entries) {
    const local = localById.get(String(ce.id));
    if (!local) {
      newEntries.push(ce);
      continue;
    }
    if (ce.updatedAt && (!local.updatedAt || ce.updatedAt > local.updatedAt)) {
      Object.assign(local, ce);
      updatedCount++;
    }
  }
  const changed = localLog.normalizedCount > 0 || newEntries.length > 0 || updatedCount > 0;
  if (!changed) return false;
  const merged = newEntries.length
    ? [...localLog.entries, ...newEntries].sort(compareLogEntries)
    : localLog.entries;
  saveLog(merged);
  return true;
}
```

- [ ] **Step 5: Commit**

```bash
git add lifeguardclock.js tests/test_LifeguardClock.html
git commit -m "feat: mergeUserEntries respects updatedAt for propagating editor corrections"
```

---

## Task 3: Cleanup-Backup + Rollback

**Files:**
- Modify: `lifeguardclock.js` — add `davPutJsonForce` after `davPutJsonWithEtag`
- Modify: `editor-app.js` — add `davPutJsonForce`; backup-snapshot + rollback in `runMonthCleanupCloud`

- [ ] **Step 1: Add `davPutJsonForce` to `lifeguardclock.js`**

Find the closing `}` of `davPutJsonWithEtag` in `lifeguardclock.js` (currently around line 1492). Insert immediately after it:

```js
// Unconditional PUT (no If-Match, no If-None-Match) — for rollback paths only.
// DO NOT use for regular sync writes; ETag protection should always be preferred.
async function davPutJsonForce(url, content, cfg) {
  const resp = await fetch(url, {
    method: 'PUT',
    headers: cloudHeaders(cfg),
    body: JSON.stringify(content),
  });
  if (!resp.ok) throw new Error(`Force PUT ${url}: HTTP ${resp.status}`);
}
```

- [ ] **Step 2: Add `davPutJsonForce` to `editor-app.js`**

Find the closing `}` of `davPutJsonWithEtag` in `editor-app.js` (currently around line 307). Insert immediately after it:

```js
// Unconditional PUT (no If-Match, no If-None-Match) — for rollback paths only.
// DO NOT use for regular sync writes; ETag protection should always be preferred.
async function davPutJsonForce(url, content, creds) {
  const resp = await fetch(url, {
    method: 'PUT',
    headers: {
      Authorization: cloudAuth(creds),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(content),
  });
  if (!resp.ok) throw new Error(`Force PUT ${url}: HTTP ${resp.status}`);
}
```

- [ ] **Step 3: Replace the cleanup PUT phase with backup + rollback logic**

Find `editor-app.js:702-717` (the current try/catch block with the two `for...of` loops). The CURRENT block is:

```js
    try {
      for (const [href, pif] of Object.entries(modifiedPifs)) {
        const url = IS_PROXY ? href : creds.url.trim().replace(/\/$/, '') + (href.startsWith('/') ? href : '/' + href);
        await davPutJsonWithEtag(url, buildPifOutput(pif), pifEtags[href] || null, creds);
      }
      for (const [filename, pif] of Object.entries(newPifs)) {
        // newPifs are created from scratch → If-None-Match: * (no ETag)
        await davPutJsonWithEtag(`${base}/${filename}`, buildPifOutput(pif), null, creds);
      }
    } catch (e) {
      if (e.code === 'ETAG_CONFLICT') {
        showToast('Bereinigung abgebrochen — anderes Gerät hat parallel geschrieben. Bitte erneut versuchen.');
        return;
      }
      throw e;
    }
```

Replace the ENTIRE block with:

```js
    // ── Backup-Snapshot vor dem Schreiben anlegen ──
    const ts = new Date();
    const stamp = `${ts.getFullYear()}${String(ts.getMonth()+1).padStart(2,'0')}${String(ts.getDate()).padStart(2,'0')}_${String(ts.getHours()).padStart(2,'0')}${String(ts.getMinutes()).padStart(2,'0')}${String(ts.getSeconds()).padStart(2,'0')}`;
    const backupName = `lgc_backup_${stamp}.json`;
    const backupFolder = `${base}/cleanup_backups`;
    const backupUrl = `${backupFolder}/${backupName}`;
    await fetch(backupFolder, { method: 'MKCOL', headers: { Authorization: auth } }).catch(() => {});
    const backupData = {
      version: 1,
      createdAt: new Date().toISOString(),
      sourcePifs: Object.fromEntries(
        Object.keys(pifMap).map(href => [href, { etag: pifEtags[href] || null, pif: pifMap[href] }])
      ),
    };
    try {
      await davPutJsonWithEtag(backupUrl, backupData, null, creds);
    } catch (e) {
      showToast(`Backup-Datei konnte nicht angelegt werden — Cleanup abgebrochen (${e.message})`);
      return;
    }

    // ── PUT-Phase mit Tracking & Rollback ──
    const writtenModified = [];
    const writtenNew = [];
    try {
      for (const [href, pif] of Object.entries(modifiedPifs)) {
        const url = IS_PROXY ? href : creds.url.trim().replace(/\/$/, '') + (href.startsWith('/') ? href : '/' + href);
        await davPutJsonWithEtag(url, buildPifOutput(pif), pifEtags[href] || null, creds);
        writtenModified.push({ href, url });
      }
      for (const [filename, pif] of Object.entries(newPifs)) {
        const url = `${base}/${filename}`;
        await davPutJsonWithEtag(url, buildPifOutput(pif), null, creds);
        writtenNew.push({ filename, url });
      }
    } catch (writeErr) {
      // Rollback: bereits geschriebene Files auf Backup-Stand zurücksetzen
      let restoreFailures = 0;
      for (const { href, url } of writtenModified) {
        const original = backupData.sourcePifs[href]?.pif;
        if (!original) { restoreFailures++; continue; }
        try { await davPutJsonForce(url, original, creds); }
        catch { restoreFailures++; }
      }
      for (const { url } of writtenNew) {
        try {
          await fetch(url, { method: 'DELETE', headers: { Authorization: auth } });
        } catch { restoreFailures++; }
      }
      if (restoreFailures === 0) {
        showToast(`Bereinigung fehlgeschlagen (${writeErr.message}) — Stand vor Cleanup wiederhergestellt`);
      } else {
        showToast(`Bereinigung fehlgeschlagen — Wiederherstellung unvollständig (${restoreFailures} Datei(en)). Backup: cleanup_backups/${backupName}`);
      }
      return;
    }
```

Note: this block deliberately removes the old `e.code === 'ETAG_CONFLICT'` special case. With the rollback in place, ALL write errors (including 412) now trigger the rollback path with a unified user message. The 412 case is still detectable in `writeErr.message` if needed, but the rollback semantics are uniform.

- [ ] **Step 4: Manual sanity test**

Read the diff for `editor-app.js`. Verify:
- Backup-PUT happens BEFORE any PIF writes
- `backupData.sourcePifs` is keyed by href and contains both etag and pif content
- `writtenModified` and `writtenNew` arrays track successful PUTs
- Rollback iterates BOTH arrays
- `davPutJsonForce` is used for restoring modified PIFs (unconditional overwrite)
- `DELETE` is used for removing newly-created PIFs
- `restoreFailures` counter distinguishes "clean rollback" vs "partial rollback" toasts

Also: Search for `markEntryUpdated` in editor-app.js — there must still be exactly 6 occurrences (1 def + 5 calls) from Task 1. The cleanup changes should NOT have affected those.

- [ ] **Step 5: Commit**

```bash
git add lifeguardclock.js editor-app.js
git commit -m "feat: cleanup writes backup snapshot + rolls back on write failure"
```

---

## Self-Review Checklist (done)

**Spec coverage:**
- ✅ `updatedAt` field in entries — Task 1 (set) + Task 2 (read)
- ✅ `markEntryUpdated` helper at all editor mutation sites — Task 1 steps 2-4
- ✅ `mergeUserEntries` updatedAt-aware logic — Task 2 step 4
- ✅ 7 new merge tests — Task 2 step 2
- ✅ Cleanup backup snapshot before writes — Task 3 step 3
- ✅ Backup in `cleanup_backups/` subfolder — Task 3 step 3
- ✅ Auto-rollback on cleanup failure — Task 3 step 3
- ✅ `davPutJsonForce` for rollback — Task 3 steps 1-2
- ✅ `MKCOL` for backup folder, idempotent — Task 3 step 3
- ✅ Rollback uses `DELETE` for newPifs — Task 3 step 3
- ✅ Distinguishes clean vs partial rollback in toast — Task 3 step 3

**Placeholder scan:** No TBDs, all code blocks complete.

**Type consistency:**
- `markEntryUpdated(entry)` — same signature everywhere
- `davPutJsonForce(url, content, cfg|creds)` — same signature, just param name differs (cfg main, creds editor)
- `backupData.sourcePifs[href]` shape: `{ etag, pif }` — consistent in build and rollback paths
- `writtenModified` items: `{ href, url }` — used consistently
- `writtenNew` items: `{ filename, url }` — used consistently
- `updatedAt` comparison: lexicographic ISO string compare with `>` — consistent in test copy AND production
