# Dashboard-Timeline Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ein neuer Dashboard-Tab „Timeline" zeigt für einen navigierbaren Tag alle Personen gleichzeitig als Gantt-Balken auf einer Tageszeit-Achse.

**Architecture:** `buildDB` sammelt in seiner vorhandenen Start/Stop-Paarungs-Schleife zusätzlich Roh-Intervalle (`DB.intervals[day]`). Zwei reine Funktionen (`timelineAxis`, `sortPersonsByFirstActivity`) bereiten Achse und Personenreihenfolge auf. `renderTimeline()` zeichnet pro Person eine Spur mit `left%`/`width%`-Balken, analog zur bestehenden Editor-Timeline.

**Tech Stack:** Vanilla JS (IIFE in `dashboard-app.js`), HTML/CSS in `dashboard.html`, headless Test-Suite (`tests/test_dashboard.html`, ausgeführt via `npm test` / `run-tests.mjs` mit puppeteer-core).

## Global Constraints

- **1:1-Kopien synchron halten:** `buildDB` existiert doppelt — produktiv in `dashboard-app.js:300` und als (vereinfachte) Test-Kopie in `tests/test_dashboard.html:94`. Neue reine Funktionen (`timelineAxis`, `sortPersonsByFirstActivity`) werden in BEIDE Dateien gelegt. Die Test-Kopie von `buildDB` hat **keine** Cross-Day-Orphan-Rekonstruktion (bewusste, bestehende Vereinfachung) — das bleibt so.
- **Kanonisches Testkommando:** `npm test` (führt alle `tests/test_*.html` headless aus).
- **Bestehende Muster beibehalten:** Tab folgt dem Aufbau von `tab-days` (nav-bar mit `nav-arrow`/`nav-label`, `*-empty`/`*-data`-Umschaltung in `renderAll`).
- **Tagesgrenze:** Logischer Tag via vorhandenes `entryLogicalDay` (Tagesgrenze `CONFIG.dayBoundaryHour`, Default 4 Uhr). Nicht neu erfinden.
- **Typfarben/Labels:** aus `T_INFO` (`.main`) und `TYPES`-Reihenfolge; Helfer `tStyle`, `tColor`, `fmtMs`, `fmtDateLong`, `escHtml` wiederverwenden.
- **Konstanten in Tests:** `H1`=3600000, `H2`=7200000, `H3`=10800000 sind im Test-File bereits definiert; `const HOUR = 3600000;` in neuen Test-Blöcken lokal definieren.

---

### Task 1: `DB.intervals` aus `buildDB`

**Files:**
- Modify: `tests/test_dashboard.html:94-148` (Test-Kopie von `buildDB`)
- Modify: `dashboard-app.js:300-383` (produktives `buildDB`)
- Test: `tests/test_dashboard.html` (neue Suite am Dateiende, vor `render()`/Abschluss)

**Interfaces:**
- Produces: `buildDB(entries)` liefert zusätzlich `intervals`:
  `{ intervals: { [day:string]: Array<{ person:string, typ:string, start:number(ms), end:number|null, open:boolean }> }, … }`.
  Vollständiges Paar → `{start, end, open:false}` (start/end aus den Zeitstempeln). Offener Start ohne Stop → `{start, end:null, open:true}`. Verwaister Stop ohne rekonstruierbaren Start → kein Intervall.

- [ ] **Step 1: Failing-Test schreiben** — neue Suite ans Ende von `tests/test_dashboard.html` (unmittelbar vor dem abschließenden `render();`-Aufruf des Test-Runners):

```javascript
// ═══════════════════════════════════════════════════════════════════════════════
// Suite – buildDB: Timeline-Intervalle
// ═══════════════════════════════════════════════════════════════════════════════
suite('Suite – buildDB: Timeline-Intervalle');

const ivDB = buildDB([{
  day: '2026-03-02',
  log: [
    { aktion:'start', nutzer:'Anna', typ:'wachstunde_ehrenamtlich', zeitstempel:'2026-03-02T10:00:00.000Z', id:1 },
    { aktion:'stop',  nutzer:'Anna', typ:'wachstunde_ehrenamtlich', zeitstempel:'2026-03-02T11:00:00.000Z', dauer_ms:H1, id:2 },
  ]
}]);
const _ivs = ivDB.intervals['2026-03-02'];
eq('Intervalle: 1 Intervall erzeugt', 1, _ivs.length);
eq('Intervalle: person', 'Anna', _ivs[0].person);
eq('Intervalle: typ', 'wachstunde_ehrenamtlich', _ivs[0].typ);
eq('Intervalle: start aus Start-Zeitstempel', new Date('2026-03-02T10:00:00.000Z').getTime(), _ivs[0].start);
eq('Intervalle: end aus Stop-Zeitstempel',   new Date('2026-03-02T11:00:00.000Z').getTime(), _ivs[0].end);
ok('Intervalle: nicht offen', _ivs[0].open === false);

const ivOpenDB = buildDB([{
  day: '2026-03-03',
  log: [ { aktion:'start', nutzer:'Bob', typ:'anwesenheit', zeitstempel:'2026-03-03T09:00:00.000Z', id:1 } ]
}]);
ok('Intervalle: offener Start → open:true', ivOpenDB.intervals['2026-03-03'][0].open === true);
ok('Intervalle: offener Start → end:null', ivOpenDB.intervals['2026-03-03'][0].end === null);

const ivOrphanDB = buildDB([{
  day: '2026-03-04',
  log: [ { aktion:'stop', nutzer:'Cy', typ:'anwesenheit', zeitstempel:'2026-03-04T11:00:00.000Z', id:1 } ]
}]);
ok('Intervalle: verwaister Stop → kein Intervall',
   !(ivOrphanDB.intervals['2026-03-04'] && ivOrphanDB.intervals['2026-03-04'].length));
```

- [ ] **Step 2: Test laufen lassen, Fehlschlag bestätigen**

Run: `npm test`
Expected: FAIL in `test_dashboard.html` — `Cannot read properties of undefined (reading '2026-03-02')` (weil `ivDB.intervals` noch `undefined` ist).

- [ ] **Step 3: Test-Kopie von `buildDB` erweitern** — in `tests/test_dashboard.html` die Funktion `buildDB` (Zeilen 94-148) ersetzen durch diese Version (fügt `intervals` hinzu):

```javascript
function buildDB(entries) {
  const by = {};
  const personSet = new Set();
  const typeTotals = {};
  const intervals = {};

  const allByDay = {};
  for (const { day, log } of entries) {
    if (!allByDay[day]) allByDay[day] = [];
    allByDay[day].push(...log);
  }

  for (const [day, log] of Object.entries(allByDay)) {
    const groups = {};
    for (const e of log) {
      if (!e.nutzer || !e.typ) continue;
      const k = `${e.nutzer}\0${e.typ}`;
      if (!groups[k]) groups[k] = [];
      groups[k].push(e);
    }
    for (const grpEntries of Object.values(groups)) {
      const sorted = grpEntries.sort((a, b) => new Date(a.zeitstempel) - new Date(b.zeitstempel));
      const p = sorted[0].nutzer;
      const t = sorted[0].typ;
      let openStart = null;
      for (const e of sorted) {
        if (e.aktion === 'start') {
          openStart = e;
        } else if (e.aktion === 'stop') {
          if (!openStart) continue; // verwaister Stop → überspringen
          let durMs = (e.dauer_ms > 0) ? e.dauer_ms : null;
          if (!durMs) durMs = new Date(e.zeitstempel) - new Date(openStart.zeitstempel);
          if (durMs > 0) {
            personSet.add(p);
            if (!by[day]) by[day] = {};
            if (!by[day][p]) by[day][p] = {};
            by[day][p][t] = (by[day][p][t] || 0) + durMs;
            typeTotals[t] = (typeTotals[t] || 0) + durMs;
            (intervals[day] ??= []).push({
              person: p, typ: t,
              start: new Date(openStart.zeitstempel).getTime(),
              end:   new Date(e.zeitstempel).getTime(),
              open:  false,
            });
          }
          openStart = null;
        }
      }
      if (openStart) {
        (intervals[day] ??= []).push({
          person: p, typ: t,
          start: new Date(openStart.zeitstempel).getTime(),
          end: null, open: true,
        });
      }
    }
  }

  const days = Object.keys(by).sort();
  const persons = [...personSet].sort();
  const weekMap = {};
  for (const d of days) {
    const wk = isoWeekKey(d);
    if (!weekMap[wk]) weekMap[wk] = [];
    weekMap[wk].push(d);
  }
  const weeks = Object.keys(weekMap).sort();
  return { by, days, persons, weekMap, weeks, typeTotals, intervals };
}
```

- [ ] **Step 4: Test laufen lassen, Erfolg bestätigen**

Run: `npm test`
Expected: PASS — alle Suiten grün, neue „Timeline-Intervalle"-Asserts bestehen.

- [ ] **Step 5: Produktives `buildDB` spiegeln** — in `dashboard-app.js` die Funktion `buildDB` (Zeilen 300-383) anpassen:

  (a) Nach `let ignoredOrphanStops = 0;` ergänzen:
```javascript
      const intervals = {};   // intervals[day] = [{person, typ, start, end, open}]
```

  (b) Im **Cross-Day-Orphan-Zweig** direkt nach der bestehenden Zeile
  `by[startDay][p][t] = (by[startDay][p][t] || 0) + durMs;` ergänzen:
```javascript
                    (intervals[startDay] ??= []).push({
                      person: p, typ: t,
                      start: new Date(startTs).getTime(),
                      end:   new Date(e.zeitstempel).getTime(),
                      open:  false,
                    });
```

  (c) Im **normalen Paar-Zweig** direkt nach
  `by[day][p][t] = (by[day][p][t] || 0) + durMs;` (gefolgt von der `typeTotals`-Zeile) ergänzen:
```javascript
                (intervals[day] ??= []).push({
                  person: p, typ: t,
                  start: new Date(openStart.zeitstempel).getTime(),
                  end:   new Date(e.zeitstempel).getTime(),
                  open:  false,
                });
```

  (d) Nach der inneren `for (const e of sorted)`-Schleife, noch innerhalb von
  `for (const grpEntries …)`, einen offenen Start abfangen:
```javascript
          if (openStart) {
            (intervals[day] ??= []).push({
              person: p, typ: t,
              start: new Date(openStart.zeitstempel).getTime(),
              end: null, open: true,
            });
          }
```

  (e) Den Rückgabewert erweitern:
```javascript
      return { by, days, persons, weekMap, weeks, typeTotals, ignoredOrphanStops, intervals };
```

- [ ] **Step 6: Commit**

```bash
git add tests/test_dashboard.html dashboard-app.js
git commit -m "feat(dashboard): buildDB sammelt Timeline-Intervalle (DB.intervals)"
```

---

### Task 2: Reine Funktion `timelineAxis`

**Files:**
- Modify: `tests/test_dashboard.html` (Funktion + Tests)
- Modify: `dashboard-app.js` (Funktion)

**Interfaces:**
- Consumes: Intervall-Array aus Task 1.
- Produces: `timelineAxis(intervals)` → `{ minMs:number, maxMs:number } | null`.
  `minMs` = kleinster `start`, auf volle Stunde abgerundet. `maxMs` = größtes `end` (offene Intervalle steuern ihren `start` bei), auf volle Stunde aufgerundet. Leeres/fehlendes Array → `null`.

- [ ] **Step 1: Failing-Test schreiben** — neue Suite ans Ende von `tests/test_dashboard.html`:

```javascript
// ═══════════════════════════════════════════════════════════════════════════════
// Suite – timelineAxis
// ═══════════════════════════════════════════════════════════════════════════════
suite('Suite – timelineAxis');
{
  const HOUR = 3600000;
  eq('leer → null', null, timelineAxis([]));
  eq('fehlend → null', null, timelineAxis(undefined));

  const ax = timelineAxis([
    { person:'A', typ:'x', start: 5*HOUR + 1800000, end: 7*HOUR + 600000, open:false },
  ]);
  eq('minMs auf volle Stunde abgerundet', 5*HOUR, ax.minMs);
  eq('maxMs auf volle Stunde aufgerundet', 8*HOUR, ax.maxMs);

  const axOpen = timelineAxis([
    { person:'A', typ:'x', start: 10*HOUR, end:null, open:true },
  ]);
  eq('offenes Intervall: maxMs aus start', 10*HOUR, axOpen.maxMs);
  eq('offenes Intervall: minMs aus start', 10*HOUR, axOpen.minMs);
}
```

- [ ] **Step 2: Test laufen lassen, Fehlschlag bestätigen**

Run: `npm test`
Expected: FAIL — `timelineAxis is not defined`.

- [ ] **Step 3: Funktion implementieren** — in `tests/test_dashboard.html` (bei den anderen reinen Funktionen, z. B. nach `attendanceCoverage`) UND in `dashboard-app.js` (z. B. direkt nach `attendanceCoverage`, vor `renderOverview`) identisch einfügen:

```javascript
function timelineAxis(intervals) {
  if (!Array.isArray(intervals) || intervals.length === 0) return null;
  const HOUR = 3600000;
  let min = Infinity, max = -Infinity;
  for (const iv of intervals) {
    if (iv.start < min) min = iv.start;
    const end = iv.open ? iv.start : iv.end;
    if (end > max) max = end;
  }
  return { minMs: Math.floor(min / HOUR) * HOUR, maxMs: Math.ceil(max / HOUR) * HOUR };
}
```

- [ ] **Step 4: Test laufen lassen, Erfolg bestätigen**

Run: `npm test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add tests/test_dashboard.html dashboard-app.js
git commit -m "feat(dashboard): timelineAxis (Stunden-gerundete Zeitachse)"
```

---

### Task 3: Reine Funktion `sortPersonsByFirstActivity`

**Files:**
- Modify: `tests/test_dashboard.html` (Funktion + Tests)
- Modify: `dashboard-app.js` (Funktion)

**Interfaces:**
- Consumes: Intervall-Array aus Task 1.
- Produces: `sortPersonsByFirstActivity(intervals)` → `string[]` (Personen nach frühestem `start` aufsteigend; Gleichstand alphabetisch via `localeCompare`).

- [ ] **Step 1: Failing-Test schreiben** — neue Suite ans Ende von `tests/test_dashboard.html`:

```javascript
// ═══════════════════════════════════════════════════════════════════════════════
// Suite – sortPersonsByFirstActivity
// ═══════════════════════════════════════════════════════════════════════════════
suite('Suite – sortPersonsByFirstActivity');
{
  const HOUR = 3600000;
  const order = sortPersonsByFirstActivity([
    { person:'Bea', typ:'x', start: 9*HOUR,  end:10*HOUR, open:false },
    { person:'Ann', typ:'x', start: 11*HOUR, end:12*HOUR, open:false },
    { person:'Bea', typ:'y', start: 8*HOUR,  end: 9*HOUR, open:false },
  ]);
  eq('Reihenfolge nach frühester Aktivität', ['Bea','Ann'], order);

  const tie = sortPersonsByFirstActivity([
    { person:'Zoe', typ:'x', start: 9*HOUR, end:10*HOUR, open:false },
    { person:'Amy', typ:'x', start: 9*HOUR, end:10*HOUR, open:false },
  ]);
  eq('Gleichstand → alphabetisch', ['Amy','Zoe'], tie);

  eq('leer → []', [], sortPersonsByFirstActivity([]));
}
```

- [ ] **Step 2: Test laufen lassen, Fehlschlag bestätigen**

Run: `npm test`
Expected: FAIL — `sortPersonsByFirstActivity is not defined`.

- [ ] **Step 3: Funktion implementieren** — in `tests/test_dashboard.html` UND `dashboard-app.js` identisch (direkt nach `timelineAxis`) einfügen:

```javascript
function sortPersonsByFirstActivity(intervals) {
  const first = new Map();
  for (const iv of intervals) {
    const cur = first.get(iv.person);
    if (cur === undefined || iv.start < cur) first.set(iv.person, iv.start);
  }
  return [...first.keys()].sort((a, b) => {
    const fa = first.get(a), fb = first.get(b);
    return fa !== fb ? fa - fb : a.localeCompare(b);
  });
}
```

- [ ] **Step 4: Test laufen lassen, Erfolg bestätigen**

Run: `npm test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add tests/test_dashboard.html dashboard-app.js
git commit -m "feat(dashboard): sortPersonsByFirstActivity (Personenreihenfolge)"
```

---

### Task 4: Timeline-Tab — HTML & CSS

**Files:**
- Modify: `dashboard.html` (Tab-Button, Panel, CSS)

**Interfaces:**
- Produces: DOM-Elemente `tab-timeline`, `timeline-empty`, `timeline-data`, `tl-prev`, `tl-next`, `tl-label-main`, `tl-label-sub`, `tl-view`; CSS-Klassen `dtl-*`. Task 5 hängt sich an diese IDs/Klassen.

- [ ] **Step 1: Tab-Button ergänzen** — in `dashboard.html` nach der „Tage"-Schaltfläche (`<button class="tab-btn" data-tab="days">…`, Zeile ~390) einfügen:

```html
    <button class="tab-btn" data-tab="timeline">&#x23F1; Timeline</button>
```

- [ ] **Step 2: Panel ergänzen** — in `dashboard.html` direkt nach dem schließenden `</section>` von `tab-days` (Zeile ~431) einfügen:

```html
  <!-- ── Timeline ───────────────────────────────────────────── -->
  <section class="tab-panel" id="tab-timeline">
    <div class="empty-state" id="timeline-empty">
      <div class="empty-icon">&#x23F1;</div>
      <div class="empty-title">Keine Daten geladen</div>
    </div>
    <div id="timeline-data" style="display:none">
      <div class="nav-bar">
        <button class="nav-arrow" id="tl-prev" disabled>&#x2039;</button>
        <div class="nav-label">
          <div class="nav-label-main" id="tl-label-main"></div>
          <div class="nav-label-sub"  id="tl-label-sub"></div>
        </div>
        <button class="nav-arrow" id="tl-next">&#x203A;</button>
      </div>
      <div id="tl-view"></div>
    </div>
  </section>
```

- [ ] **Step 3: CSS ergänzen** — in `dashboard.html` im `<style>`-Block (z. B. nach den `.data-table`-Regeln, vor `</style>`) einfügen:

```css
    /* ── Timeline (Tages-Gantt) ─────────────────────────────── */
    .dtl-legend { display:flex; flex-wrap:wrap; gap:14px; margin:4px 0 14px; }
    .dtl-legend-item { display:flex; align-items:center; gap:6px; font-size:12px; color:var(--text-2); }
    .dtl-legend-dot { width:12px; height:12px; border-radius:3px; display:inline-block; }
    .dtl-axis { position:relative; height:18px; margin-left:140px; border-bottom:1px solid var(--border); }
    .dtl-tick { position:absolute; transform:translateX(-50%); font-size:11px; color:var(--text-3); top:0; white-space:nowrap; }
    .dtl-rows { margin-top:6px; }
    .dtl-row { display:flex; align-items:center; height:30px; }
    .dtl-name { width:140px; flex:0 0 140px; font-size:13px; color:var(--text); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; padding-right:8px; }
    .dtl-track { position:relative; flex:1; height:22px; background:var(--bg3); border-radius:4px; }
    .dtl-seg { position:absolute; top:3px; height:16px; border-radius:3px; opacity:0.95; }
    .dtl-seg-anw { top:0; height:22px; opacity:0.18; border-radius:4px; }
    .dtl-seg-open { opacity:0.5; background-image:repeating-linear-gradient(45deg, rgba(255,255,255,.35) 0 4px, transparent 4px 8px); }
    .dtl-empty { padding:24px; text-align:center; color:var(--text-3); }
```

- [ ] **Step 4: Regression prüfen** — die Test-Suite lädt zwar nur `test_dashboard.html`, aber als Sicherheitsnetz:

Run: `npm test`
Expected: PASS (unverändert grün; HTML/CSS-Änderung berührt keine getestete Logik).

- [ ] **Step 5: Commit**

```bash
git add dashboard.html
git commit -m "feat(dashboard): Timeline-Tab (HTML + CSS-Gerüst)"
```

---

### Task 5: `renderTimeline` + State + Verdrahtung

**Files:**
- Modify: `dashboard-app.js` (State `tlDayIdx`, `renderTimeline`, `renderAll`, Init, Nav-Listener)

**Interfaces:**
- Consumes: `DB.intervals` (Task 1), `timelineAxis` (Task 2), `sortPersonsByFirstActivity` (Task 3), DOM aus Task 4, Helfer `fmtDateLong`/`fmtMs`/`escHtml`/`T_INFO`/`TYPES`.
- Produces: gerenderte Timeline beim Laden + Tag-Navigation.

- [ ] **Step 1: State-Variable ergänzen** — in `dashboard-app.js` bei den State-Variablen (nach `let weekIdx = 0;`, Zeile ~112):

```javascript
    let tlDayIdx = 0;
```

- [ ] **Step 2: `renderTimeline` implementieren** — in `dashboard-app.js` nach `renderDay()` (nach Zeile ~606) einfügen:

```javascript
    // ─── Timeline (Tages-Gantt) ────────────────────────────────────────────────
    function renderTimeline() {
      if (!DB || DB.days.length === 0) return;
      if (tlDayIdx < 0) tlDayIdx = 0;
      if (tlDayIdx > DB.days.length - 1) tlDayIdx = DB.days.length - 1;
      const day = DB.days[tlDayIdx];
      document.getElementById('tl-label-main').textContent = fmtDateLong(day);
      document.getElementById('tl-label-sub').textContent  = `Tag ${tlDayIdx+1} von ${DB.days.length}`;
      document.getElementById('tl-prev').disabled = tlDayIdx === 0;
      document.getElementById('tl-next').disabled = tlDayIdx === DB.days.length - 1;

      const view = document.getElementById('tl-view');
      const intervals = (DB.intervals && DB.intervals[day]) || [];
      const axis = timelineAxis(intervals);
      if (!axis) { view.innerHTML = '<div class="dtl-empty">Keine Einträge für diesen Tag</div>'; return; }
      const { minMs, maxMs } = axis;
      const range = (maxMs - minMs) || 3600000;
      const HOUR = 3600000;
      const fmtClock = ms => new Date(ms).toLocaleTimeString('de-DE', { hour:'2-digit', minute:'2-digit' });

      const usedTypes = new Set(intervals.map(iv => iv.typ));
      const legendHtml = '<div class="dtl-legend">' +
        TYPES.filter(t => usedTypes.has(t)).map(t =>
          `<div class="dtl-legend-item"><span class="dtl-legend-dot" style="background:${(T_INFO[t]||{main:'#888'}).main}"></span>${escHtml(T_INFO[t]?.label||t)}</div>`
        ).join('') + '</div>';

      let axisHtml = '<div class="dtl-axis">';
      for (let t = minMs; t <= maxMs; t += HOUR) {
        const left = ((t - minMs) / range * 100).toFixed(2);
        axisHtml += `<span class="dtl-tick" style="left:${left}%">${fmtClock(t)}</span>`;
      }
      axisHtml += '</div>';

      const persons = sortPersonsByFirstActivity(intervals);
      let rowsHtml = '';
      for (const person of persons) {
        // Anwesenheit zuerst (Hintergrund), Tätigkeiten danach (darüber)
        const pIvs = intervals.filter(iv => iv.person === person)
          .sort((a, b) => (a.typ === 'anwesenheit' ? 0 : 1) - (b.typ === 'anwesenheit' ? 0 : 1));
        let segs = '';
        for (const iv of pIvs) {
          const start = iv.start;
          const end   = iv.open ? maxMs : iv.end;
          const left  = ((start - minMs) / range * 100).toFixed(2);
          const width = (Math.max(0, end - start) / range * 100).toFixed(2);
          const color = (T_INFO[iv.typ]||{main:'#888'}).main;
          const cls   = iv.typ === 'anwesenheit' ? 'dtl-seg dtl-seg-anw'
                      : iv.open ? 'dtl-seg dtl-seg-open' : 'dtl-seg';
          const label = T_INFO[iv.typ]?.label || iv.typ;
          const range2 = iv.open ? `${fmtClock(start)}–offen` : `${fmtClock(start)}–${fmtClock(end)} · ${fmtMs(end - start)}`;
          segs += `<div class="${cls}" style="left:${left}%;width:${width}%;background:${color}"
            title="${escHtml(person)} · ${escHtml(label)} · ${range2}"></div>`;
        }
        rowsHtml += `<div class="dtl-row">
          <div class="dtl-name" title="${escHtml(person)}">${escHtml(person)}</div>
          <div class="dtl-track">${segs}</div>
        </div>`;
      }

      view.innerHTML = legendHtml + axisHtml + `<div class="dtl-rows">${rowsHtml}</div>`;
    }

    document.getElementById('tl-prev').addEventListener('click', () => { tlDayIdx--; renderTimeline(); });
    document.getElementById('tl-next').addEventListener('click', () => { tlDayIdx++; renderTimeline(); });
```

- [ ] **Step 3: In `renderAll` einbinden** — in `dashboard-app.js` die Tab-Liste (Zeile ~387) und die Render-Aufrufe ergänzen:

```javascript
    function renderAll() {
      ['overview','days','timeline','weeks','persons','export'].forEach(t => {
        document.getElementById(`${t}-empty`).style.display = 'none';
        document.getElementById(`${t}-data`).style.display  = '';
      });
      renderOverview();
      renderDay();
      renderTimeline();
      renderWeek();
      renderPersonFilter();
      renderPersonDetail();
    }
```

- [ ] **Step 4: Init-Index setzen** — an den beiden Stellen, an denen `dayIdx = DB.days.length - 1;` initialisiert wird (`dashboard-app.js` ~Zeile 263 und ~Zeile 893), jeweils direkt darunter ergänzen:

```javascript
      tlDayIdx = DB.days.length - 1;
```

- [ ] **Step 5: Regressionstests laufen lassen**

Run: `npm test`
Expected: PASS (Logik-Suiten unverändert grün; `renderTimeline` ist DOM-Code und nicht test-abgedeckt — konsistent mit der bestehenden Dashboard-Teststrategie).

- [ ] **Step 6: Manuelle Sicht-Prüfung**

`dashboard.html` im Browser öffnen, echte `lgc_pif_*.json` laden, Tab „Timeline" öffnen. Erwartet: pro Person eine Zeile, Anwesenheit als blasser Balken, Tätigkeiten als farbige Segmente, Stunden-Achse oben, Vor/Zurück blättert Tage, Tooltip zeigt „Person · Typ · von–bis · Dauer".

- [ ] **Step 7: Commit**

```bash
git add dashboard-app.js
git commit -m "feat(dashboard): renderTimeline + Tag-Navigation + renderAll-Einbindung"
```

---

### Task 6: Changelog-Eintrag

**Files:**
- Modify: `CHANGELOG.md`

**Interfaces:**
- Produces: `## [Unreleased]`-Abschnitt, den der Release-Ablauf später in eine Versionsnummer umbenennt.

- [ ] **Step 1: Unreleased-Abschnitt ergänzen** — in `CHANGELOG.md` direkt nach der Einleitung (vor `## [1.4.3]`) einfügen:

```markdown
## [Unreleased]

### Hinzugefügt

- **Dashboard: Timeline-Tab** (`dashboard.html`, `dashboard-app.js`): Neue Ansicht, die
  für einen navigierbaren Tag alle Personen gleichzeitig als Gantt-Balken auf einer
  Tageszeit-Achse zeigt. Anwesenheit als blasser Hintergrund-Balken, Tätigkeiten als
  kräftige farbige Segmente; Tooltip mit Person · Typ · Uhrzeit · Dauer. Neue reine
  Funktionen `timelineAxis` und `sortPersonsByFirstActivity`; `buildDB` liefert zusätzlich
  `DB.intervals`.

---
```

- [ ] **Step 2: Commit**

```bash
git add CHANGELOG.md
git commit -m "docs: Changelog für Dashboard-Timeline"
```

---

## Self-Review

**1. Spec coverage:**
- Neuer „Timeline"-Tab, ein Tag, navigierbar → Task 4 (HTML) + Task 5 (State/Nav). ✓
- Eine Zeile pro Person, sortiert nach erster Aktivität → Task 3 + Task 5. ✓
- Anwesenheit blasser Hintergrund-Balken, Tätigkeiten kräftig darauf → Task 4 (CSS `dtl-seg-anw`) + Task 5 (Render-Reihenfolge). ✓
- Stunden-Achse dynamisch, auf volle Stunde gerundet, gemeinsam → Task 2 + Task 5. ✓
- Tooltip Person · Typ · von–bis · Dauer → Task 5. ✓
- Datenmodell `DB.intervals[day]`, end aus Stop-Zeitstempel, offener Start → Task 1. ✓
- Reine, testbare Funktionen → Tasks 1-3 mit Tests. ✓
- Edge Cases: verwaister Stop (kein Intervall, Task 1 Test), offener Start (Task 1 Test), Cross-Day-Orphan (produktiv gespiegelt, Task 1 Step 5b), Überlappung solider Segmente (akzeptiert, Render zeichnet überlagert). ✓
- YAGNI: keine Woche/Zoom/Filter — nicht im Plan. ✓

**2. Placeholder scan:** Keine TBD/TODO; alle Code-Schritte vollständig.

**3. Type consistency:** `intervals`-Objektform `{person, typ, start, end, open}` einheitlich in Tasks 1, 2, 3, 5. Funktionsnamen `timelineAxis`/`sortPersonsByFirstActivity`/`renderTimeline`/`buildDB` durchgängig identisch. DOM-IDs (`tl-prev/tl-next/tl-label-main/tl-label-sub/tl-view`, `timeline-empty/timeline-data`, `tab-timeline`) in Task 4 definiert und in Task 5 konsumiert. ✓

**Hinweis (bewusst):** Ein Tag mit ausschließlich offenem Start (keine abgeschlossene Arbeit) erscheint nicht in `DB.days` (das aus `by` abgeleitet wird) und ist damit nicht navigierbar — akzeptierte Vereinfachung, da kein geleisteter Stundenwert vorliegt.
