# PIF ETag/If-Match Optimistic Concurrency Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Protect all PIF write paths against multi-device concurrent overwrites by using WebDAV ETag-based optimistic concurrency.

**Architecture:** Introduce two helpers — a low-level `davPutJsonWithEtag(url, content, etag, ...)` that issues a single PUT with `If-Match`/`If-None-Match: *`, and a high-level `pifPutWithMerge(url, mergeFn, ..., opts)` that wraps a read-modify-write loop with retry on HTTP 412. `pushUserPif` and `_saveEntriesToCloudPif` use `pifPutWithMerge` (auto-retry with re-merge). `runMonthCleanupCloud` captures ETags during its initial GET phase and uses `davPutJsonWithEtag` directly with `maxRetries: 1`-semantics (abort on first 412, sequential PUTs).

**Tech Stack:** Vanilla JS, WebDAV/Nextcloud, browser-based HTML test runner. No npm/jest.

---

## File Map

| File | Change |
|---|---|
| `lifeguardclock.js` | Add `davPutJsonWithEtag` + `pifPutWithMerge` helpers; refactor `pushUserPif` |
| `editor-app.js` | Mirror both helpers (different auth scheme); refactor `_saveEntriesToCloudPif`; refactor `runMonthCleanupCloud` to capture ETags + sequential PUTs |
| `tests/test_LifeguardClock.html` | Add 1:1 copies of both helpers + new test suite (7+ tests) |

---

## Context for the Implementer

**PIF files** are per-user-per-month JSON files in WebDAV at `lgc_pif_<userId>_<month>.json`. Shape:
```json
{ "version": 1, "userId": "...", "userName": "...", "month": "2026-05", "exported": "...", "entries": [...] }
```

**Existing globals/helpers used:**
- `cloudHeaders(cfg, extra?)` in `lifeguardclock.js` — returns `{ Authorization: 'Basic ...', 'Content-Type': 'application/json', ...extra }`
- `cloudAuth(creds)` in `editor-app.js` — returns just the `'Basic ...'` string
- `cloudDavBase(cfg|creds)` — WebDAV base URL builder
- `getCloudConfig()` / `getCloudCreds()` — cloud credentials accessors
- `isCloudConfigured(cfg)` — boolean check
- `compareLogEntries(a, b)` in `lifeguardclock.js` — sort comparator for entries
- `buildPifOutput(pif)` in `editor-app.js` — adds `exported` + `count` fields
- `addCloudErr(msg)` in `lifeguardclock.js` — push error to cloud-errors panel
- `showToast(msg)` — transient notification

**Editor and main app are independent modules.** `editor.html` loads only `editor-app.js`; `LifeguardClock.html` loads only `lifeguardclock.js`. They share localStorage but NOT JS scope. Each file gets its own copy of the helpers with the appropriate auth construction.

**Test file pattern:** browser-based async IIFE, no jest. Tests for helpers in `tests/test_LifeguardClock.html` only — `editor-app.js` copies are visually verified as 1:1. Mock fetch returns objects like `{ ok: true, status: 200, headers: { get: (n) => ... }, json: async () => ({...}) }`. New test suites go before the `/* ══ Auswertung ══ */` section near the end of the file.

**WebDAV ETag behavior on Nextcloud:**
- `GET` returns `ETag` response header (a string, may include quotes)
- `PUT` accepts `If-Match: <etag>` → 412 Precondition Failed if mismatch
- `PUT` accepts `If-None-Match: *` → 412 if file already exists
- The ETag value should be passed verbatim — no quote stripping

---

## Task 1: Helpers in `lifeguardclock.js` + tests

**Files:**
- Modify: `lifeguardclock.js` — add helpers after `cloudHeaders` (~line 1473)
- Modify: `tests/test_LifeguardClock.html` — add function copies + 7-test suite before "Auswertung" section

- [ ] **Step 1: Add helpers to `lifeguardclock.js`**

Insert immediately after the `cloudHeaders(cfg, extra)` function in `lifeguardclock.js` (find `function cloudHeaders` near line 1466; insert right after its closing `}`):

```js
// Low-level PIF PUT with explicit ETag. Pass etag=null for new file (sends If-None-Match: *).
// Throws on HTTP error. 412 → 'Konflikt – Datei wurde von anderem Gerät geändert'.
async function davPutJsonWithEtag(url, content, etag, cfg) {
  const ifHeader = etag
    ? { 'If-Match': etag }
    : { 'If-None-Match': '*' };
  const resp = await fetch(url, {
    method: 'PUT',
    headers: { ...cloudHeaders(cfg), ...ifHeader },
    body: JSON.stringify(content),
  });
  if (resp.ok) return;
  if (resp.status === 412) throw new Error('Konflikt – Datei wurde von anderem Gerät geändert');
  throw new Error(`PUT ${url}: HTTP ${resp.status}`);
}

// High-level PIF read-modify-write with retry on 412.
// mergeFn(existing) returns the new JSON to write. existing is null if file does not exist.
// On 412: re-reads, calls mergeFn again, retries. After maxRetries: throws.
async function pifPutWithMerge(url, mergeFn, cfg, opts = {}) {
  const maxRetries = opts.maxRetries ?? 3;
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    let existing = null;
    let etag = null;
    const r = await fetch(url, { headers: cloudHeaders(cfg), cache: 'no-store' });
    if (r.ok) {
      existing = await r.json();
      etag = r.headers.get('ETag');
    } else if (r.status !== 404) {
      throw new Error(`Read ${url}: HTTP ${r.status}`);
    }
    const newContent = await mergeFn(existing);
    try {
      await davPutJsonWithEtag(url, newContent, etag, cfg);
      return true;
    } catch (e) {
      if (e.message.startsWith('Konflikt') && attempt + 1 < maxRetries) continue;
      throw e;
    }
  }
  throw new Error(`${url}: nach ${maxRetries} Versuchen weiterhin Konflikt`);
}
```

- [ ] **Step 2: Add 1:1 function copies + test suite to `tests/test_LifeguardClock.html`**

Open `tests/test_LifeguardClock.html` and find the `/* ══════════════════════════════════════════════════════════════ \n   Auswertung` block near the end. Insert the following block **immediately before** it (so it sits after the existing `loadYearlyHoursFromCloud` and `computeHoursFromPIFs` blocks):

```html
/* ── davPutJsonWithEtag + pifPutWithMerge – 1:1 aus lifeguardclock.js ── */
async function davPutJsonWithEtag(url, content, etag, cfg) {
  const ifHeader = etag
    ? { 'If-Match': etag }
    : { 'If-None-Match': '*' };
  const resp = await fetch(url, {
    method: 'PUT',
    headers: { ...cloudHeaders(cfg), ...ifHeader },
    body: JSON.stringify(content),
  });
  if (resp.ok) return;
  if (resp.status === 412) throw new Error('Konflikt – Datei wurde von anderem Gerät geändert');
  throw new Error(`PUT ${url}: HTTP ${resp.status}`);
}

async function pifPutWithMerge(url, mergeFn, cfg, opts = {}) {
  const maxRetries = opts.maxRetries ?? 3;
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    let existing = null;
    let etag = null;
    const r = await fetch(url, { headers: cloudHeaders(cfg), cache: 'no-store' });
    if (r.ok) {
      existing = await r.json();
      etag = r.headers.get('ETag');
    } else if (r.status !== 404) {
      throw new Error(`Read ${url}: HTTP ${r.status}`);
    }
    const newContent = await mergeFn(existing);
    try {
      await davPutJsonWithEtag(url, newContent, etag, cfg);
      return true;
    } catch (e) {
      if (e.message.startsWith('Konflikt') && attempt + 1 < maxRetries) continue;
      throw e;
    }
  }
  throw new Error(`${url}: nach ${maxRetries} Versuchen weiterhin Konflikt`);
}

/* helper to build mock fetch Response-like objects with headers */
function mockResp({ ok = true, status = 200, etag = null, json = null }) {
  return {
    ok,
    status,
    headers: { get: (name) => (name === 'ETag' && etag) ? etag : null },
    json: async () => json,
  };
}

suite('davPutJsonWithEtag + pifPutWithMerge');

await test('pifPutWithMerge: Erfolg beim ersten Versuch', async () => {
  _testCloudCfg = { url: 'https://cloud.test', user: 'alice', pass: 'secret' };
  const calls = [];
  const origFetch = window.fetch;
  window.fetch = async (url, init) => {
    calls.push({ method: init?.method || 'GET', url, headers: init?.headers });
    if (!init?.method || init.method === 'GET') return mockResp({ ok: true, status: 200, etag: '"abc"', json: { entries: [] } });
    return mockResp({ ok: true, status: 200 });
  };
  let mergeCalls = 0;
  const ok = await pifPutWithMerge('https://cloud.test/x.json', (existing) => {
    mergeCalls++;
    return { entries: [{ id: 1 }] };
  }, _testCloudCfg);
  window.fetch = origFetch;
  assert(ok === true, 'soll true zurückgeben');
  assertEqual(mergeCalls, 1, 'mergeFn 1× aufgerufen');
  const putCall = calls.find(c => c.method === 'PUT');
  assert(putCall, 'PUT wurde aufgerufen');
  assertEqual(putCall.headers['If-Match'], '"abc"', 'If-Match: "abc"');
});

await test('pifPutWithMerge: Neue Datei (GET 404, PUT mit If-None-Match: *)', async () => {
  _testCloudCfg = { url: 'https://cloud.test', user: 'alice', pass: 'secret' };
  let putHeaders = null;
  const origFetch = window.fetch;
  window.fetch = async (url, init) => {
    if (!init?.method || init.method === 'GET') return mockResp({ ok: false, status: 404 });
    putHeaders = init.headers;
    return mockResp({ ok: true, status: 201 });
  };
  const ok = await pifPutWithMerge('https://cloud.test/new.json', (existing) => {
    assertEqual(existing, null, 'existing soll null sein bei 404');
    return { entries: [] };
  }, _testCloudCfg);
  window.fetch = origFetch;
  assert(ok === true);
  assertEqual(putHeaders['If-None-Match'], '*', 'If-None-Match: *');
  assert(!putHeaders['If-Match'], 'kein If-Match');
});

await test('pifPutWithMerge: 412 + Retry erfolgreich', async () => {
  _testCloudCfg = { url: 'https://cloud.test', user: 'alice', pass: 'secret' };
  let mergeCalls = 0;
  let putAttempts = 0;
  const etags = ['"v1"', '"v2"'];
  let getCalls = 0;
  const origFetch = window.fetch;
  window.fetch = async (url, init) => {
    if (!init?.method || init.method === 'GET') {
      return mockResp({ ok: true, status: 200, etag: etags[getCalls++], json: { entries: [] } });
    }
    putAttempts++;
    if (putAttempts === 1) return mockResp({ ok: false, status: 412 });
    return mockResp({ ok: true, status: 200 });
  };
  const ok = await pifPutWithMerge('https://cloud.test/x.json', () => {
    mergeCalls++;
    return { entries: [] };
  }, _testCloudCfg);
  window.fetch = origFetch;
  assert(ok === true);
  assertEqual(mergeCalls, 2, 'mergeFn 2× aufgerufen (1× pro Versuch)');
  assertEqual(putAttempts, 2, '2 PUT-Versuche');
});

await test('pifPutWithMerge: 412 nach allen Retries → wirft', async () => {
  _testCloudCfg = { url: 'https://cloud.test', user: 'alice', pass: 'secret' };
  const origFetch = window.fetch;
  window.fetch = async (url, init) => {
    if (!init?.method || init.method === 'GET') return mockResp({ ok: true, status: 200, etag: '"v"', json: { entries: [] } });
    return mockResp({ ok: false, status: 412 });
  };
  let err = null;
  try {
    await pifPutWithMerge('https://cloud.test/x.json', () => ({ entries: [] }), _testCloudCfg, { maxRetries: 2 });
  } catch (e) { err = e; }
  window.fetch = origFetch;
  assertNotNull(err, 'soll Exception werfen');
});

await test('pifPutWithMerge: maxRetries: 1 → 412 wirft sofort', async () => {
  _testCloudCfg = { url: 'https://cloud.test', user: 'alice', pass: 'secret' };
  let putAttempts = 0;
  const origFetch = window.fetch;
  window.fetch = async (url, init) => {
    if (!init?.method || init.method === 'GET') return mockResp({ ok: true, status: 200, etag: '"v"', json: { entries: [] } });
    putAttempts++;
    return mockResp({ ok: false, status: 412 });
  };
  let err = null;
  try {
    await pifPutWithMerge('https://cloud.test/x.json', () => ({ entries: [] }), _testCloudCfg, { maxRetries: 1 });
  } catch (e) { err = e; }
  window.fetch = origFetch;
  assertNotNull(err, 'soll Exception werfen');
  assertEqual(putAttempts, 1, 'genau 1 PUT-Versuch');
});

await test('pifPutWithMerge: Server ohne ETag-Header → behandelt wie neue Datei', async () => {
  _testCloudCfg = { url: 'https://cloud.test', user: 'alice', pass: 'secret' };
  let putHeaders = null;
  const origFetch = window.fetch;
  window.fetch = async (url, init) => {
    if (!init?.method || init.method === 'GET') return mockResp({ ok: true, status: 200, etag: null, json: { entries: [] } });
    putHeaders = init.headers;
    return mockResp({ ok: true, status: 200 });
  };
  await pifPutWithMerge('https://cloud.test/x.json', () => ({ entries: [] }), _testCloudCfg);
  window.fetch = origFetch;
  assertEqual(putHeaders['If-None-Match'], '*', 'fallback auf If-None-Match: *');
});

await test('pifPutWithMerge: 5xx beim PUT → wirft Error mit HTTP-Status', async () => {
  _testCloudCfg = { url: 'https://cloud.test', user: 'alice', pass: 'secret' };
  const origFetch = window.fetch;
  window.fetch = async (url, init) => {
    if (!init?.method || init.method === 'GET') return mockResp({ ok: true, status: 200, etag: '"v"', json: { entries: [] } });
    return mockResp({ ok: false, status: 503 });
  };
  let err = null;
  try {
    await pifPutWithMerge('https://cloud.test/x.json', () => ({ entries: [] }), _testCloudCfg);
  } catch (e) { err = e; }
  window.fetch = origFetch;
  assertNotNull(err);
  assert(err.message.includes('503'), 'Fehlermeldung enthält 503: ' + err.message);
});

await test('davPutJsonWithEtag: Erfolg mit etag', async () => {
  _testCloudCfg = { url: 'https://cloud.test', user: 'alice', pass: 'secret' };
  let putHeaders = null;
  const origFetch = window.fetch;
  window.fetch = async (url, init) => {
    putHeaders = init.headers;
    return mockResp({ ok: true, status: 200 });
  };
  await davPutJsonWithEtag('https://cloud.test/x.json', { entries: [] }, '"abc"', _testCloudCfg);
  window.fetch = origFetch;
  assertEqual(putHeaders['If-Match'], '"abc"');
});

await test('davPutJsonWithEtag: 412 → wirft Konflikt-Error', async () => {
  _testCloudCfg = { url: 'https://cloud.test', user: 'alice', pass: 'secret' };
  const origFetch = window.fetch;
  window.fetch = async () => mockResp({ ok: false, status: 412 });
  let err = null;
  try {
    await davPutJsonWithEtag('https://cloud.test/x.json', { entries: [] }, '"v"', _testCloudCfg);
  } catch (e) { err = e; }
  window.fetch = origFetch;
  assertNotNull(err);
  assert(err.message.startsWith('Konflikt'), 'Fehlermeldung startet mit "Konflikt": ' + err.message);
});
```

- [ ] **Step 3: Open `tests/test_LifeguardClock.html` in a browser**

Expected: all 9 tests in suite `davPutJsonWithEtag + pifPutWithMerge` show `✓`. All prior suites still green.

- [ ] **Step 4: Commit**

```bash
git add lifeguardclock.js tests/test_LifeguardClock.html
git commit -m "feat: add pifPutWithMerge + davPutJsonWithEtag helpers for ETag concurrency"
```

---

## Task 2: Refactor `pushUserPif` to use `pifPutWithMerge`

**Files:**
- Modify: `lifeguardclock.js:1624-1688` — rewrite `pushUserPif`

The existing function does Read → merge local entries + auto-stops → PUT. The new version moves the merge logic into a `mergeFn` closure.

- [ ] **Step 1: Replace `pushUserPif` in `lifeguardclock.js`**

Find the existing `async function pushUserPif(userId, month = todayISO().slice(0, 7)) {` block (~line 1624) and replace the ENTIRE function (up to and including the closing `}` before `async function fetchUserPif`) with:

```js
async function pushUserPif(userId, month = todayISO().slice(0, 7)) {
  const cfg = getCloudConfig();
  if (!isCloudConfigured(cfg)) return false;
  const user = getUsers().find(u => u.id === userId);
  if (!user) return false;
  const pifUrl = `${cloudDavBase(cfg)}/lgc_pif_${userId}_${month}.json`;

  const _cutoff = CONFIG.logStartDate;
  const localEntries = getLogByMonth(month)
    .filter(e => e.nutzer === user.name && e.zeitstempel?.startsWith(month))
    .filter(e => !_cutoff || !e.zeitstempel || e.zeitstempel >= _cutoff);

  try {
    await ensureCloudFolder(cfg);
    await pifPutWithMerge(pifUrl, (existing) => {
      const cloudEntries = Array.isArray(existing?.entries) ? existing.entries : [];
      const cloudIds = new Set(cloudEntries.map(e => String(e.id)));
      const merged = [...cloudEntries];
      for (const e of localEntries) {
        if (!e.auto && !cloudIds.has(String(e.id))) merged.push(e);
      }
      for (const autoStop of localEntries.filter(e => e.auto && e.aktion === 'stop')) {
        if (cloudIds.has(String(autoStop.id))) continue;
        const stopTs = new Date(autoStop.zeitstempel).getTime();
        const pairedStart = merged
          .filter(e => e.nutzer === autoStop.nutzer && e.typ === autoStop.typ &&
                       e.aktion === 'start' && new Date(e.zeitstempel).getTime() < stopTs)
          .sort((a, b) => new Date(b.zeitstempel) - new Date(a.zeitstempel))[0];
        if (!pairedStart) continue;
        const startTs = new Date(pairedStart.zeitstempel).getTime();
        const hasRealStop = merged.some(e =>
          e.nutzer === autoStop.nutzer && e.typ === autoStop.typ && e.aktion === 'stop' &&
          new Date(e.zeitstempel).getTime() > startTs && new Date(e.zeitstempel).getTime() <= stopTs
        );
        if (!hasRealStop) merged.push(autoStop);
      }
      return {
        version:  1,
        userId,
        userName: user.name,
        month,
        exported: new Date().toISOString(),
        entries:  merged.sort(compareLogEntries),
      };
    }, cfg);
    return true;
  } catch (e) {
    addCloudErr(e?.message || `PIF ${userId}/${month}: Sync fehlgeschlagen`);
    return false;
  }
}
```

- [ ] **Step 2: Open `tests/test_LifeguardClock.html` in browser**

Expected: all prior suites still green. The refactor is behavior-equivalent for non-concurrent cases.

- [ ] **Step 3: Commit**

```bash
git add lifeguardclock.js
git commit -m "refactor: pushUserPif uses pifPutWithMerge for ETag-protected sync"
```

---

## Task 3: Mirror helpers + refactor `_saveEntriesToCloudPif` in `editor-app.js`

**Files:**
- Modify: `editor-app.js` — add helper copies (using `cloudAuth(creds)` instead of `cloudHeaders(cfg)`); refactor `_saveEntriesToCloudPif`

- [ ] **Step 1: Add helpers to `editor-app.js`**

Find the `cloudAuth(creds)` function in `editor-app.js` (~line 280). Insert the following block **immediately after** its closing `}`:

```js
// Mirror of pifPutWithMerge from lifeguardclock.js, using cloudAuth(creds) for the editor's
// credentials shape. Identical logic.
async function davPutJsonWithEtag(url, content, etag, creds) {
  const ifHeader = etag
    ? { 'If-Match': etag }
    : { 'If-None-Match': '*' };
  const resp = await fetch(url, {
    method: 'PUT',
    headers: {
      Authorization: cloudAuth(creds),
      'Content-Type': 'application/json',
      ...ifHeader,
    },
    body: JSON.stringify(content),
  });
  if (resp.ok) return;
  if (resp.status === 412) throw new Error('Konflikt – Datei wurde von anderem Gerät geändert');
  throw new Error(`PUT ${url}: HTTP ${resp.status}`);
}

async function pifPutWithMerge(url, mergeFn, creds, opts = {}) {
  const maxRetries = opts.maxRetries ?? 3;
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    let existing = null;
    let etag = null;
    const r = await fetch(url, { headers: { Authorization: cloudAuth(creds) }, cache: 'no-store' });
    if (r.ok) {
      existing = await r.json();
      etag = r.headers.get('ETag');
    } else if (r.status !== 404) {
      throw new Error(`Read ${url}: HTTP ${r.status}`);
    }
    const newContent = await mergeFn(existing);
    try {
      await davPutJsonWithEtag(url, newContent, etag, creds);
      return true;
    } catch (e) {
      if (e.message.startsWith('Konflikt') && attempt + 1 < maxRetries) continue;
      throw e;
    }
  }
  throw new Error(`${url}: nach ${maxRetries} Versuchen weiterhin Konflikt`);
}
```

- [ ] **Step 2: Refactor `_saveEntriesToCloudPif` in `editor-app.js`**

Find `async function _saveEntriesToCloudPif(userId, month, entries, creds) {` (~line 1427) and replace the **entire function** with:

```js
async function _saveEntriesToCloudPif(userId, month, entries, creds) {
  const base = cloudDavBase(creds);
  const url  = `${base}/lgc_pif_${userId}_${month}.json`;
  await pifPutWithMerge(url, (existing) => {
    const cloudEntries = Array.isArray(existing?.entries) ? existing.entries : [];
    const ids = new Set(cloudEntries.map(e => String(e.id)));
    const newEntries = entries.filter(e => !ids.has(String(e.id)));
    const base = existing ?? { version: 1, userId, month };
    return buildPifOutput({ ...base, entries: [...cloudEntries, ...newEntries] });
  }, creds);
}
```

- [ ] **Step 3: Manual sanity test**

There are no automated tests for editor cloud sync in `tests/test_editor.html`. Visually verify the diff in `editor-app.js`:
- New helpers immediately after `cloudAuth`
- `_saveEntriesToCloudPif` no longer reads/PUTs directly; uses `pifPutWithMerge`
- All other code unchanged

- [ ] **Step 4: Commit**

```bash
git add editor-app.js
git commit -m "refactor: editor uses pifPutWithMerge for ETag-protected PIF writes"
```

---

## Task 4: Refactor `runMonthCleanupCloud` with sequential PUTs + abort-on-412

**Files:**
- Modify: `editor-app.js:577-670` — `runMonthCleanupCloud`

The cleanup must capture each PIF's ETag during its GET phase and use those exact ETags during the PUT phase. `Promise.all` is replaced with a sequential loop so the first 412 aborts cleanly without leaving in-flight parallel writes.

- [ ] **Step 1: Modify the GET phase to capture ETags**

Find the GET phase in `runMonthCleanupCloud` (the `await Promise.all(pifHrefs.map(async href => { ... }))` block at ~line 599). Replace it with:

```js
const pifMap = {};
const pifEtags = {};  // href → ETag from GET (or null if missing)
await Promise.all(pifHrefs.map(async href => {
  const url = IS_PROXY ? href : creds.url.trim().replace(/\/$/, '') + (href.startsWith('/') ? href : '/' + href);
  try {
    const r = await fetch(url, { headers: { Authorization: auth }, cache: 'no-store' });
    if (r.ok) {
      pifMap[href] = await r.json();
      pifEtags[href] = r.headers.get('ETag');
    }
  } catch {}
}));
```

- [ ] **Step 2: Replace the PUT phase (Promise.all) with sequential davPutJsonWithEtag calls**

Find the existing `const hdrs = { Authorization: auth, 'Content-Type': 'application/json' };` line followed by `await Promise.all([...])` block (~lines 647-658). Replace **both** with:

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
  if (e.message.startsWith('Konflikt')) {
    showToast('Bereinigung abgebrochen — anderes Gerät hat parallel geschrieben. Bitte erneut versuchen.');
    return;
  }
  throw e;
}
```

Note: this replaces the previous PUT loop entirely. The error toast for non-412 errors is still produced by the outer `catch (e)` block at line 665 (which says `showToast('Fehler: ' + e.message);`).

- [ ] **Step 3: Manual sanity test**

Visually verify the diff:
- `pifEtags` map populated during GET
- PUT loop is sequential `for...of`, not `Promise.all`
- Uses `davPutJsonWithEtag` with captured ETag for modified files
- New files use `null` ETag (→ If-None-Match: *)
- 412 catch produces specific toast and `return`s; other errors fall through to outer handler

- [ ] **Step 4: Commit**

```bash
git add editor-app.js
git commit -m "refactor: runMonthCleanupCloud uses ETag + sequential PUT, abort on 412"
```

---

## Self-Review Checklist (done)

**Spec coverage:**
- ✅ Helper `pifPutWithMerge` with retry — Task 1
- ✅ `If-Match` on update, `If-None-Match: *` on create — Task 1
- ✅ Retry on 412 with re-merge — Task 1 + test 3
- ✅ Cleanup uses `maxRetries: 1` semantics + sequential — Task 4 (via `davPutJsonWithEtag` direct call)
- ✅ pushUserPif refactored — Task 2
- ✅ _saveEntriesToCloudPif refactored — Task 3
- ✅ Cleanup refactored — Task 4
- ✅ Toast on cleanup conflict — Task 4 step 2
- ✅ Server-without-ETag fallback to If-None-Match: * — Task 1 + test 6
- ✅ 7 tests (actually 9 in this plan) — Task 1 step 2

**Placeholder scan:** No TBDs, all code blocks complete.

**Type consistency:**
- `pifPutWithMerge(url, mergeFn, cfg|creds, opts)` — same signature in both files, just last param name differs by convention (cfg in main app, creds in editor)
- `davPutJsonWithEtag(url, content, etag, cfg|creds)` — same
- Mock `mockResp({ ok, status, etag, json })` — consistent across tests
- Error messages: "Konflikt – Datei wurde von anderem Gerät geändert" — used consistently (the retry-loop check `e.message.startsWith('Konflikt')`)
