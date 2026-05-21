# „Meine Stunden" – Jahresdaten aus der Cloud Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the local-only single-month hour view with a full-year cloud-sourced view that reads all PIF files for the current calendar year.

**Architecture:** Two new pure/async functions (`computeHoursFromPIFs`, `loadYearlyHoursFromCloud`) are added to `lifeguardclock.js`. `showMyHours()` becomes async, opens the overlay immediately with a spinner, loads cloud data, adds the live session via `getTypeStartMs()`, then renders. `renderMyHours()` changes signature to accept a pre-computed `mine` object. Offline fallback uses the existing `computeHours()` local function.

**Tech Stack:** Vanilla JS, WebDAV/Nextcloud (existing pattern), browser-based HTML test runner (no npm/bundler).

---

## File Map

| File | Change |
|---|---|
| `lifeguardclock.js` | Add `computeHoursFromPIFs`, `loadYearlyHoursFromCloud`; modify `showMyHours`, `renderMyHours` |
| `tests/test_LifeguardClock.html` | Change `const currentUser` → `let`; add `cloudDavBase`/`cloudHeaders` stubs; copy `computeHoursFromPIFs`; add new test suite |

---

## Context for the Implementer

**PIF files** are per-user monthly cloud files: `lgc_pif_<userId>_YYYY-MM.json`.  
Shape: `{ entries: [ { id, nutzer, typ, aktion: 'start'|'stop', zeitstempel: ISO-string, ... } ] }`

**Existing globals used:**
- `currentUser` — `{ id: string, name: string, ... }`
- `TYPES` — array of `{ key, label, logType, color, ... }`
- `getCloudConfig()` — returns `{ url, user, pass }` or `null`
- `isCloudConfigured(cfg)` — returns boolean
- `cloudDavBase(cfg)` — returns WebDAV base URL string
- `cloudHeaders(cfg, extra?)` — returns auth headers object
- `getTypeStartMs(userName, logType)` — returns epoch-ms of open session start, or `null`
- `computeHours()` — reads local log, returns `{ [userName]: { [logType]: { totalMs, active } } }`
- `showToast(msg)` — shows a transient notification
- `pad(n)` — zero-pads a number to 2 digits
- `fmtQuarterH(ms)` — rounds ms DOWN to 15-min blocks, formats as "1,25h" string
- `escHtml(s)` — HTML-escapes a string

**Current `showMyHours()` location:** `lifeguardclock.js` line ~3448  
**Current `renderMyHours()` location:** `lifeguardclock.js` line ~3458  
**Current `computeHours()` location:** `lifeguardclock.js` line ~2288  
Insert `computeHoursFromPIFs` immediately after `computeHours()` ends (~line 2321).  
Insert `loadYearlyHoursFromCloud` immediately before `showMyHours()` (~line 3448).

**Tests** live in `tests/test_LifeguardClock.html`. They are an async IIFE. Functions are either copied 1:1 from `lifeguardclock.js` (with the comment `// 1:1 aus lifeguardclock.js`) or stubbed. New test suites go before the `/* ══ Auswertung ══ */` block at line ~3244. Open the HTML file in a browser to run tests — there is no `npm test`.

---

## Task 1: `computeHoursFromPIFs` — pure function + tests

**Files:**
- Modify: `lifeguardclock.js` (insert after `computeHours()` ~line 2321)
- Modify: `tests/test_LifeguardClock.html` (add function copy + test suite)

- [ ] **Step 1: Add the test suite to `test_LifeguardClock.html`**

Insert this block immediately before the `/* ══════════════════════════════════════════════════════════════` line that starts the "Auswertung" section (~line 3244). The function copy goes first, then the test suite.

```html
/* ── computeHoursFromPIFs – 1:1 aus lifeguardclock.js ──────── */
function computeHoursFromPIFs(entries, userName) {
  const result = {};
  const open   = {};
  [...entries]
    .filter(e => e.nutzer === userName)
    .sort((a, b) => new Date(a.zeitstempel) - new Date(b.zeitstempel))
    .forEach(e => {
      const k = e.typ;
      if (!result[k]) result[k] = { totalMs: 0 };
      if (e.aktion === 'start') {
        open[k] = new Date(e.zeitstempel).getTime();
      } else if (e.aktion === 'stop' && open[k] != null) {
        result[k].totalMs += new Date(e.zeitstempel).getTime() - open[k];
        delete open[k];
      }
    });
  return result;
}

suite('computeHoursFromPIFs');

await test('leeres Array → leeres Objekt', () => {
  assertEqual(Object.keys(computeHoursFromPIFs([], 'Max')).length, 0);
});

await test('ein vollständiges Paar → korrekte Dauer', () => {
  const entries = [
    { nutzer: 'Max', typ: 'wachdienst', aktion: 'start', zeitstempel: '2026-05-01T08:00:00.000Z' },
    { nutzer: 'Max', typ: 'wachdienst', aktion: 'stop',  zeitstempel: '2026-05-01T10:00:00.000Z' },
  ];
  const r = computeHoursFromPIFs(entries, 'Max');
  assertEqual(r['wachdienst'].totalMs, 2 * 3600000, 'erwartet 2h in ms');
});

await test('zwei Paare gleicher Typ → addiert', () => {
  const entries = [
    { nutzer: 'Max', typ: 'wachdienst', aktion: 'start', zeitstempel: '2026-05-01T08:00:00.000Z' },
    { nutzer: 'Max', typ: 'wachdienst', aktion: 'stop',  zeitstempel: '2026-05-01T10:00:00.000Z' },
    { nutzer: 'Max', typ: 'wachdienst', aktion: 'start', zeitstempel: '2026-05-02T09:00:00.000Z' },
    { nutzer: 'Max', typ: 'wachdienst', aktion: 'stop',  zeitstempel: '2026-05-02T11:30:00.000Z' },
  ];
  const r = computeHoursFromPIFs(entries, 'Max');
  assertEqual(r['wachdienst'].totalMs, 4.5 * 3600000, 'erwartet 4,5h');
});

await test('verwaister Start (kein Stop) → 0ms', () => {
  const entries = [
    { nutzer: 'Max', typ: 'wachdienst', aktion: 'start', zeitstempel: '2026-05-01T08:00:00.000Z' },
  ];
  const r = computeHoursFromPIFs(entries, 'Max');
  assertEqual(r['wachdienst']?.totalMs ?? 0, 0, 'verwaister Start zählt 0ms');
});

await test('verwaister Stop (kein Start) → ignoriert', () => {
  const entries = [
    { nutzer: 'Max', typ: 'wachdienst', aktion: 'stop', zeitstempel: '2026-05-01T10:00:00.000Z' },
  ];
  const r = computeHoursFromPIFs(entries, 'Max');
  assertEqual(r['wachdienst']?.totalMs ?? 0, 0);
});

await test('anderer Nutzer wird ignoriert', () => {
  const entries = [
    { nutzer: 'Anna', typ: 'wachdienst', aktion: 'start', zeitstempel: '2026-05-01T08:00:00.000Z' },
    { nutzer: 'Anna', typ: 'wachdienst', aktion: 'stop',  zeitstempel: '2026-05-01T10:00:00.000Z' },
  ];
  const r = computeHoursFromPIFs(entries, 'Max');
  assertEqual(Object.keys(r).length, 0, 'fremde Einträge ignoriert');
});

await test('zwei Typen unabhängig summiert', () => {
  const entries = [
    { nutzer: 'Max', typ: 'wachdienst',  aktion: 'start', zeitstempel: '2026-05-01T08:00:00.000Z' },
    { nutzer: 'Max', typ: 'wachdienst',  aktion: 'stop',  zeitstempel: '2026-05-01T09:00:00.000Z' },
    { nutzer: 'Max', typ: 'anwesenheit', aktion: 'start', zeitstempel: '2026-05-01T10:00:00.000Z' },
    { nutzer: 'Max', typ: 'anwesenheit', aktion: 'stop',  zeitstempel: '2026-05-01T10:30:00.000Z' },
  ];
  const r = computeHoursFromPIFs(entries, 'Max');
  assertEqual(r['wachdienst'].totalMs,  1 * 3600000, 'wachdienst: 1h');
  assertEqual(r['anwesenheit'].totalMs, 0.5 * 3600000, 'anwesenheit: 30min');
});

await test('Einträge nicht in Zeitreihenfolge → trotzdem korrekt', () => {
  const entries = [
    { nutzer: 'Max', typ: 'wachdienst', aktion: 'stop',  zeitstempel: '2026-05-01T10:00:00.000Z' },
    { nutzer: 'Max', typ: 'wachdienst', aktion: 'start', zeitstempel: '2026-05-01T08:00:00.000Z' },
  ];
  const r = computeHoursFromPIFs(entries, 'Max');
  assertEqual(r['wachdienst'].totalMs, 2 * 3600000, 'korrekt auch bei falscher Reihenfolge');
});
```

- [ ] **Step 2: Open `tests/test_LifeguardClock.html` in a browser**

Verify the new suite `computeHoursFromPIFs` shows `✗` (all 7 tests fail with "computeHoursFromPIFs is not defined" or similar).  
If they fail for that reason, the test is correctly red. Proceed.

- [ ] **Step 3: Add `computeHoursFromPIFs` to `lifeguardclock.js`**

Insert this block immediately after the closing `}` of `computeHours()` (after line ~2321, before `function fmtDurationMs`):

```js
// Computes completed-pair totals for one user from a flat array of PIF entries.
// Orphan starts (no matching stop) are ignored – live elapsed is added separately.
function computeHoursFromPIFs(entries, userName) {
  const result = {};
  const open   = {};
  [...entries]
    .filter(e => e.nutzer === userName)
    .sort((a, b) => new Date(a.zeitstempel) - new Date(b.zeitstempel))
    .forEach(e => {
      const k = e.typ;
      if (!result[k]) result[k] = { totalMs: 0 };
      if (e.aktion === 'start') {
        open[k] = new Date(e.zeitstempel).getTime();
      } else if (e.aktion === 'stop' && open[k] != null) {
        result[k].totalMs += new Date(e.zeitstempel).getTime() - open[k];
        delete open[k];
      }
    });
  return result;
}
```

- [ ] **Step 4: Reload `tests/test_LifeguardClock.html` in the browser**

All 7 tests in suite `computeHoursFromPIFs` must show `✓`. All pre-existing tests must still pass.

- [ ] **Step 5: Commit**

```bash
git add lifeguardclock.js tests/test_LifeguardClock.html
git commit -m "feat: add computeHoursFromPIFs for yearly cloud hour calculation"
```

---

## Task 2: `loadYearlyHoursFromCloud` + async `showMyHours` + `renderMyHours(mine)`

**Files:**
- Modify: `lifeguardclock.js` (add `loadYearlyHoursFromCloud`; rewrite `showMyHours`; update `renderMyHours`)
- Modify: `tests/test_LifeguardClock.html` (change `const currentUser` → `let`; add stubs; add test suite)

### 2a — Test scaffolding in `test_LifeguardClock.html`

- [ ] **Step 1: Change `const currentUser` to `let` in `test_LifeguardClock.html`**

Find line ~66: `const currentUser = null;`  
Replace with: `let currentUser = null;`

- [ ] **Step 2: Add stubs for `cloudDavBase` and `cloudHeaders` in `test_LifeguardClock.html`**

These are needed because `loadYearlyHoursFromCloud` calls them. Add immediately after the existing `function resetFetchPifCalls()` block (~line 89):

```js
function cloudDavBase(cfg) {
  return `${(cfg.url || 'https://cloud.test').replace(/\/$/, '')}/remote.php/dav/files/${cfg.user}/LifeguardClock`;
}
function cloudHeaders(cfg, extra) {
  return { 'Authorization': 'Basic test', ...extra };
}
```

- [ ] **Step 3: Add the `loadYearlyHoursFromCloud` function copy + test suite to `test_LifeguardClock.html`**

Insert immediately before the `/* ── computeHoursFromPIFs` block added in Task 1 (i.e., keep Task 1's block in place, insert this one just before it):

```js
/* ── loadYearlyHoursFromCloud – 1:1 aus lifeguardclock.js ─── */
async function loadYearlyHoursFromCloud() {
  const cfg = getCloudConfig();
  if (!isCloudConfigured(cfg)) throw new Error('Cloud nicht konfiguriert');
  const year     = new Date().getFullYear();
  const curMonth = new Date().getMonth() + 1;
  const userId   = currentUser.id;
  const base     = cloudDavBase(cfg);
  const hdrs     = cloudHeaders(cfg, { cache: 'no-store' });
  const months   = [];
  for (let m = 1; m <= curMonth; m++) months.push(`${year}-${pad(m)}`);
  let reachedCloud = false;
  const fetches = months.map(async mon => {
    try {
      const resp = await fetch(`${base}/lgc_pif_${userId}_${mon}.json`, { headers: hdrs, cache: 'no-store' });
      reachedCloud = true;
      if (!resp.ok) return [];
      const data = await resp.json();
      return Array.isArray(data.entries) ? data.entries : [];
    } catch {
      return [];
    }
  });
  const results = await Promise.all(fetches);
  if (!reachedCloud) throw new Error('Netzwerkfehler – Cloud nicht erreichbar');
  return results.flat();
}

suite('loadYearlyHoursFromCloud');

await test('wirft wenn Cloud nicht konfiguriert', async () => {
  _testCloudCfg = {};
  currentUser = { id: 'u1', name: 'Max' };
  let threw = false;
  try { await loadYearlyHoursFromCloud(); } catch { threw = true; }
  assert(threw, 'soll Exception werfen wenn Cloud nicht konfiguriert');
  currentUser = null;
});

await test('ruft fetch für jeden Monat von Jan bis heute auf', async () => {
  _testCloudCfg = { url: 'https://cloud.test', user: 'alice', pass: 'secret' };
  currentUser = { id: 'u1', name: 'Max' };
  const fetchedUrls = [];
  const origFetch = window.fetch;
  window.fetch = async (url) => {
    fetchedUrls.push(url);
    return { ok: false }; // 404 – no entries, but reachedCloud = true
  };
  try { await loadYearlyHoursFromCloud(); } catch {}
  window.fetch = origFetch;
  currentUser = null;
  const curMonth = new Date().getMonth() + 1;
  assertEqual(fetchedUrls.length, curMonth, `soll ${curMonth} fetch-Aufrufe machen (Jan–heute)`);
  assert(fetchedUrls[0].includes(`lgc_pif_u1_${new Date().getFullYear()}-01.json`), 'erster Aufruf: Januar');
  assert(fetchedUrls[curMonth - 1].includes(`lgc_pif_u1_${new Date().getFullYear()}-${pad(curMonth)}.json`), 'letzter Aufruf: aktueller Monat');
});

await test('kombiniert entries aus mehreren Monaten', async () => {
  _testCloudCfg = { url: 'https://cloud.test', user: 'alice', pass: 'secret' };
  currentUser = { id: 'u1', name: 'Max' };
  let callCount = 0;
  const origFetch = window.fetch;
  window.fetch = async (url) => {
    callCount++;
    if (url.includes('-01.json')) return { ok: true, json: async () => ({ entries: [{ nutzer: 'Max', typ: 'wachdienst', aktion: 'start', zeitstempel: '2026-01-01T08:00:00.000Z' }] }) };
    if (url.includes('-02.json')) return { ok: true, json: async () => ({ entries: [{ nutzer: 'Max', typ: 'wachdienst', aktion: 'stop',  zeitstempel: '2026-02-01T10:00:00.000Z' }] }) };
    return { ok: false };
  };
  const entries = await loadYearlyHoursFromCloud();
  window.fetch = origFetch;
  currentUser = null;
  assert(entries.length >= 2, 'soll entries aus allen erfolgreichen Monaten kombinieren');
});

await test('wirft bei komplettem Netzwerkfehler (alle fetches schlagen fehl)', async () => {
  _testCloudCfg = { url: 'https://cloud.test', user: 'alice', pass: 'secret' };
  currentUser = { id: 'u1', name: 'Max' };
  const origFetch = window.fetch;
  window.fetch = async () => { throw new Error('network error'); };
  let threw = false;
  try { await loadYearlyHoursFromCloud(); } catch { threw = true; }
  window.fetch = origFetch;
  currentUser = null;
  assert(threw, 'soll Exception werfen wenn alle fetches fehlschlagen');
});
```

- [ ] **Step 4: Open `tests/test_LifeguardClock.html` in browser**

Suite `loadYearlyHoursFromCloud` must show 4 red `✗` tests ("loadYearlyHoursFromCloud is not defined"). All prior tests still green.

### 2b — Implementation in `lifeguardclock.js`

- [ ] **Step 5: Add `loadYearlyHoursFromCloud` to `lifeguardclock.js`**

Insert immediately before `function showMyHours()` (~line 3448):

```js
async function loadYearlyHoursFromCloud() {
  const cfg = getCloudConfig();
  if (!isCloudConfigured(cfg)) throw new Error('Cloud nicht konfiguriert');
  const year     = new Date().getFullYear();
  const curMonth = new Date().getMonth() + 1;
  const userId   = currentUser.id;
  const base     = cloudDavBase(cfg);
  const hdrs     = cloudHeaders(cfg, { cache: 'no-store' });
  const months   = [];
  for (let m = 1; m <= curMonth; m++) months.push(`${year}-${pad(m)}`);
  let reachedCloud = false;
  const fetches = months.map(async mon => {
    try {
      const resp = await fetch(`${base}/lgc_pif_${userId}_${mon}.json`, { headers: hdrs, cache: 'no-store' });
      reachedCloud = true;
      if (!resp.ok) return [];
      const data = await resp.json();
      return Array.isArray(data.entries) ? data.entries : [];
    } catch {
      return [];
    }
  });
  const results = await Promise.all(fetches);
  if (!reachedCloud) throw new Error('Netzwerkfehler – Cloud nicht erreichbar');
  return results.flat();
}
```

- [ ] **Step 6: Replace `showMyHours()` in `lifeguardclock.js`**

Find and replace the entire `showMyHours()` function (~line 3448–3452):

Old:
```js
function showMyHours() {
  if (!currentUser) return;
  renderMyHours();
  document.getElementById('my-hours-overlay').classList.add('visible');
}
```

New:
```js
async function showMyHours() {
  if (!currentUser) return;
  const rowsEl = document.getElementById('my-hours-rows');
  rowsEl.innerHTML = '<div style="text-align:center;padding:24px;color:var(--text-3)">&#x23F3; Lade…</div>';
  document.getElementById('my-hours-overlay').classList.add('visible');

  let mine = {};
  try {
    const entries = await loadYearlyHoursFromCloud();
    mine = computeHoursFromPIFs(entries, currentUser.name);
  } catch {
    mine = computeHours()[currentUser.name] || {};
    showToast('Cloud nicht erreichbar – lokale Daten werden angezeigt');
  }

  // Add live elapsed for any currently open session on this device
  for (const t of TYPES) {
    const startMs = getTypeStartMs(currentUser.name, t.logType);
    if (startMs) {
      if (!mine[t.logType]) mine[t.logType] = { totalMs: 0 };
      mine[t.logType].totalMs += Date.now() - startMs;
      mine[t.logType].active = true;
    }
  }

  renderMyHours(mine);
}
```

- [ ] **Step 7: Update `renderMyHours()` in `lifeguardclock.js`**

Find and replace the entire `renderMyHours()` function (~line 3458–3481):

Old:
```js
function renderMyHours() {
  const data    = computeHours();
  const mine    = data[currentUser.name] || {};
  const rowsEl  = document.getElementById('my-hours-rows');
  ...
}
```

New (keep everything from `const allRows = TYPES.map(...)` onwards, just change the signature and remove the first two lines):

```js
function renderMyHours(mine) {
  const rowsEl  = document.getElementById('my-hours-rows');

  const allRows = TYPES.map(t => {
    const d    = mine[t.logType];
    const ms   = d?.totalMs || 0;
    const live = d?.active   || false;
    const val  = fmtQuarterH(ms);
    const colorVars = { blue: '--blue', green: '--green', amber: '--amber', red: '--red', violet: '--violet', orange: '--orange', cyan: '--cyan', pink: '--pink', lime: '--lime', grey: '--grey' };
    const _fallbackVars = ['--blue','--amber','--red','--green','--violet','--orange','--cyan','--pink','--lime','--grey'];
    const col  = `var(${colorVars[t.color] || _fallbackVars[TYPES.indexOf(t) % 5]})`;
    return `
      <div class="my-hours-row" style="border-left-color:${col}">
        <span class="my-hours-label" style="color:${col}">${escHtml(t.label)}</span>
        <span class="my-hours-val" style="color:${col}">
          ${val}<span class="my-hours-unit">h${live ? ' ●' : ''}</span>
        </span>
      </div>`;
  });

  rowsEl.innerHTML = allRows.join('');
}
```

- [ ] **Step 8: Reload `tests/test_LifeguardClock.html` in browser**

All 4 tests in suite `loadYearlyHoursFromCloud` must show `✓`. All prior suites must still be green.

- [ ] **Step 9: Manually test in the app**

Open `LifeguardClock.html` in a browser (with a valid `config.js`). Log in as any user. Tap "⏱ Meine Stunden".

Expected:
1. Overlay opens immediately with "⌛ Lade…" spinner
2. After a moment, spinner is replaced by the hour rows
3. Types with 0h show `0,0h`
4. Any currently active session shows `●`
5. If you disconnect the network and retry, a toast appears and local data is shown

- [ ] **Step 10: Commit**

```bash
git add lifeguardclock.js tests/test_LifeguardClock.html
git commit -m "feat: Meine Stunden liest kumulierte Jahresdaten aus Cloud-PIFs"
```

---

## Self-Review Checklist (done)

- **Spec coverage:**
  - ✅ Jahresdaten aus Cloud PIFs (Jan–aktueller Monat) — Task 2
  - ✅ Gleiche Darstellung wie bisher — `renderMyHours` signature change only
  - ✅ Overlay sofort öffnen mit Spinner — Step 6
  - ✅ Offline-Fallback auf lokale Daten + Toast — Step 6
  - ✅ Live-Session via `getTypeStartMs` — Step 6
  - ✅ Kein neuer Dateityp, kein Format-Änderung — confirmed
  - ✅ Kein CLOUD_BASE_URL → direkt Fallback — `isCloudConfigured` check in `loadYearlyHoursFromCloud`
  - ✅ Einzelne fehlgeschlagene Monate übersprungen — each fetch catches independently

- **Placeholder scan:** No TBDs, all code complete.

- **Type consistency:** `computeHoursFromPIFs` returns `{ [logType]: { totalMs } }` (no `active`). `showMyHours` adds `active` field when a session is open. `renderMyHours(mine)` uses `d?.active || false` — handles both cases correctly.
