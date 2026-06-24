# Gemeinde-Bericht Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ein neuer Dashboard-Tab „Gemeinde" listet für einen wählbaren Von/Bis-Zeitraum die beteiligten Personen mit Wachstunden, Sanitätsstunden und Summe (plus Gesamtzeile) auf — als druckbare Tabelle (Als-PDF über Druckdialog) und CSV-Download.

**Architecture:** Zwei reine Funktionen (`fmtHoursDec`, `gemeindeReport`) arbeiten auf dem vorhandenen `DB.by[day][person][typ]=ms`. `renderGemeinde()` zeichnet Tabelle + Überschrift; CSV nutzt das bestehende `csvDL`; „Drucken/PDF" über `window.print()` + ein `@media print`-Block. Keine neue Dependency.

**Tech Stack:** Vanilla JS (IIFE in `dashboard-app.js`), HTML/CSS in `dashboard.html`, headless Test-Suite (`tests/test_dashboard.html` via `npm test`).

## Global Constraints

- **1:1-Kopien synchron halten:** Neue reine Funktionen (`fmtHoursDec`, `gemeindeReport`) kommen IDENTISCH in `dashboard-app.js` UND `tests/test_dashboard.html` (bestehendes Muster, wie `timelineAxis`/`sortPersonsByFirstActivity`).
- **Ziel-logTypes:** `wachdienst` = „Wachstunden", `sanitaetsdienst` = „Sanitätsstunden". Spaltenüberschriften sind fest „Wachstunden"/„Sanitätsstunden" (nicht die Typ-Labels).
- **Stunden:** Dezimal mit 2 Nachkommastellen und deutschem Komma (`12,50`). Anzeige hängt „ h" an; CSV-Zelle ohne „ h".
- **CSV:** bestehendes `csvDL`/`csvCell` wiederverwenden (BOM, `;`-Trenner, Injection-Schutz).
- **Nur Beteiligte:** Personen mit `wachMs + saniMs > 0`, alphabetisch nach Name.
- **Tab-Muster:** eigener `tab-panel` mit `gemeinde-empty`/`gemeinde-data`-Umschaltung in `renderAll`; Tab-Buttons werden generisch verdrahtet (`dashboard-app.js:1049`).
- **Kanonisches Testkommando:** `npm test`.
- **Helfer wiederverwenden:** `fmtDateShort`, `escHtml`, `csvDL`, `T_INFO`.

---

### Task 1: Reine Funktion `fmtHoursDec`

**Files:**
- Modify: `tests/test_dashboard.html` (Funktion + Tests)
- Modify: `dashboard-app.js` (Funktion)

**Interfaces:**
- Produces: `fmtHoursDec(ms)` → String. `ms/3600000`, 2 Nachkommastellen (`toFixed(2)`), Punkt→Komma. `0 → "0,00"`, `5400000 → "1,50"`, `45000000 → "12,50"`.

- [ ] **Step 1: Failing-Test schreiben** — neue Suite ans Ende von `tests/test_dashboard.html` (vor dem abschließenden `render();`):

```javascript
// ═══════════════════════════════════════════════════════════════════════════════
// Suite – fmtHoursDec
// ═══════════════════════════════════════════════════════════════════════════════
suite('Suite – fmtHoursDec');
eq('0 → "0,00"',            '0,00',  fmtHoursDec(0));
eq('1,5 h → "1,50"',        '1,50',  fmtHoursDec(5400000));
eq('12,5 h → "12,50"',      '12,50', fmtHoursDec(45000000));
eq('Rundung auf 2 Stellen', '1,48',  fmtHoursDec(5340000)); // 1,48333… h
eq('deutsches Komma',       true,    fmtHoursDec(3600000).includes(','));
```

- [ ] **Step 2: Test laufen lassen, Fehlschlag bestätigen**

Run: `npm test`
Expected: FAIL in `test_dashboard.html` — `fmtHoursDec is not defined`.

- [ ] **Step 3: Funktion implementieren** — in `tests/test_dashboard.html` (bei den anderen reinen Funktionen, z. B. nach `attendanceCoverage`) UND in `dashboard-app.js` (z. B. direkt nach `attendanceCoverage`, vor `renderOverview`) identisch einfügen:

```javascript
function fmtHoursDec(ms) {
  return ((ms || 0) / 3600000).toFixed(2).replace('.', ',');
}
```

- [ ] **Step 4: Test laufen lassen, Erfolg bestätigen**

Run: `npm test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add tests/test_dashboard.html dashboard-app.js
git commit -m "feat(dashboard): fmtHoursDec (Dezimalstunden mit Komma)"
```

---

### Task 2: Reine Funktion `gemeindeReport`

**Files:**
- Modify: `tests/test_dashboard.html` (Funktion + Tests)
- Modify: `dashboard-app.js` (Funktion)

**Interfaces:**
- Consumes: `DB.by`-Struktur (`{ [day]: { [person]: { [typ]: ms } } }`).
- Produces: `gemeindeReport(by, vonDay, bisDay)` → `{ rows: [{ person, wachMs, saniMs, sumMs }], totals: { wachMs, saniMs, sumMs } }`. Summiert `wachdienst`/`sanitaetsdienst` über alle Tage mit `vonDay <= day <= bisDay` (ISO-Stringvergleich, inklusive); nur Personen mit `sumMs > 0`; alphabetisch nach `person` (`localeCompare`); `totals` = Summe über alle `rows`. `vonDay > bisDay` oder leeres `by` → leere `rows`, Nullsummen.

- [ ] **Step 1: Failing-Test schreiben** — neue Suite ans Ende von `tests/test_dashboard.html`:

```javascript
// ═══════════════════════════════════════════════════════════════════════════════
// Suite – gemeindeReport
// ═══════════════════════════════════════════════════════════════════════════════
suite('Suite – gemeindeReport');
{
  const GR_BY = {
    '2026-03-01': { 'Anna': { wachdienst: H2, anwesenheit: H2 }, 'Bea': { sanitaetsdienst: H1 } },
    '2026-03-02': { 'Anna': { wachdienst: H1 }, 'Cilly': { verwaltung: H3 } },
    '2026-03-05': { 'Bea': { wachdienst: H1, sanitaetsdienst: H1 } },
  };

  const r1 = gemeindeReport(GR_BY, '2026-03-01', '2026-03-02');
  eq('Zeitraum: 2 Beteiligte', 2, r1.rows.length);
  eq('alphabetisch sortiert', ['Anna','Bea'], r1.rows.map(r => r.person));
  eq('Anna Wachstunden über 2 Tage', H3, r1.rows[0].wachMs);
  eq('Anna Sani = 0', 0, r1.rows[0].saniMs);
  eq('Anna Summe = Wach+Sani', H3, r1.rows[0].sumMs);
  eq('Bea Sani am 01.', H1, r1.rows[1].saniMs);
  eq('Cilly (nur Verwaltung) ausgeschlossen', false, r1.rows.some(r => r.person === 'Cilly'));
  eq('Gesamt Wach', H3, r1.totals.wachMs);
  eq('Gesamt Sani', H1, r1.totals.saniMs);
  eq('Gesamt Summe', H3 + H1, r1.totals.sumMs);

  const r2 = gemeindeReport(GR_BY, '2026-03-05', '2026-03-05');
  eq('Grenze inklusive: 1 Person am 05.', 1, r2.rows.length);
  eq('Bea Summe am 05. (Wach+Sani)', H2, r2.rows[0].sumMs);

  const r3 = gemeindeReport(GR_BY, '2026-03-10', '2026-03-01');
  eq('von > bis → keine Zeilen', 0, r3.rows.length);
  eq('von > bis → Gesamt 0', 0, r3.totals.sumMs);
}
```

- [ ] **Step 2: Test laufen lassen, Fehlschlag bestätigen**

Run: `npm test`
Expected: FAIL — `gemeindeReport is not defined`.

- [ ] **Step 3: Funktion implementieren** — in `tests/test_dashboard.html` UND `dashboard-app.js` identisch (direkt nach `fmtHoursDec`) einfügen:

```javascript
function gemeindeReport(by, vonDay, bisDay) {
  const WACH = 'wachdienst', SANI = 'sanitaetsdienst';
  const acc = {}; // person → { wachMs, saniMs }
  if (by && typeof by === 'object' && vonDay <= bisDay) {
    for (const [day, persons] of Object.entries(by)) {
      if (day < vonDay || day > bisDay) continue;
      for (const [person, pd] of Object.entries(persons)) {
        if (!acc[person]) acc[person] = { wachMs: 0, saniMs: 0 };
        acc[person].wachMs += pd[WACH] || 0;
        acc[person].saniMs += pd[SANI] || 0;
      }
    }
  }
  const rows = Object.entries(acc)
    .map(([person, v]) => ({ person, wachMs: v.wachMs, saniMs: v.saniMs, sumMs: v.wachMs + v.saniMs }))
    .filter(r => r.sumMs > 0)
    .sort((a, b) => a.person.localeCompare(b.person));
  const totals = rows.reduce((t, r) => ({
    wachMs: t.wachMs + r.wachMs, saniMs: t.saniMs + r.saniMs, sumMs: t.sumMs + r.sumMs,
  }), { wachMs: 0, saniMs: 0, sumMs: 0 });
  return { rows, totals };
}
```

- [ ] **Step 4: Test laufen lassen, Erfolg bestätigen**

Run: `npm test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add tests/test_dashboard.html dashboard-app.js
git commit -m "feat(dashboard): gemeindeReport (Wach/Sani-Summen je Person im Zeitraum)"
```

---

### Task 3: Gemeinde-Tab — HTML & Print-CSS

**Files:**
- Modify: `dashboard.html` (Tab-Button, Panel, CSS)

**Interfaces:**
- Produces: DOM-Elemente `tab-gemeinde`, `gemeinde-empty`, `gemeinde-data`, `gem-von`, `gem-bis`, `gem-print`, `gem-csv`, `gem-report`; CSS-Klassen `gem-controls`, `gem-report-title`, `no-print`; `@media print`-Isolation. Task 4 hängt sich an diese IDs.

- [ ] **Step 1: Tab-Button ergänzen** — in `dashboard.html` nach der „Export"-Schaltfläche (`<button class="tab-btn" data-tab="export">…`) einfügen:

```html
    <button class="tab-btn" data-tab="gemeinde">&#x1F4CB; Gemeinde</button>
```

- [ ] **Step 2: Panel ergänzen** — in `dashboard.html` direkt nach dem schließenden `</section>` von `tab-export` einfügen:

```html
  <!-- ── Gemeinde-Bericht ───────────────────────────────────── -->
  <section class="tab-panel" id="tab-gemeinde">
    <div class="empty-state" id="gemeinde-empty">
      <div class="empty-icon">&#x1F4CB;</div>
      <div class="empty-title">Keine Daten geladen</div>
    </div>
    <div id="gemeinde-data" style="display:none">
      <div class="gem-controls no-print">
        <label>Von <input type="date" id="gem-von"></label>
        <label>Bis <input type="date" id="gem-bis"></label>
        <button class="export-btn" id="gem-print">&#x1F5A8; Drucken / Als PDF</button>
        <button class="export-btn" id="gem-csv">&#x2193; CSV herunterladen</button>
      </div>
      <div id="gem-report"></div>
    </div>
  </section>
```

- [ ] **Step 3: CSS ergänzen** — in `dashboard.html` im `<style>`-Block (z. B. nach den `.export-*`-Regeln, vor `</style>`) einfügen:

```css
    /* ── Gemeinde-Bericht ───────────────────────────────────── */
    .gem-controls { display:flex; flex-wrap:wrap; gap:14px; align-items:center; margin-bottom:18px; }
    .gem-controls label { font-size:13px; color:var(--text-2); display:flex; gap:6px; align-items:center; }
    .gem-controls input[type=date] { background:var(--bg3); color:var(--text); border:1px solid var(--border); border-radius:6px; padding:6px 8px; font:inherit; }
    .gem-report-title { font-size:18px; font-weight:600; margin-bottom:14px; }

    @media print {
      body * { visibility: hidden; }
      #tab-gemeinde, #tab-gemeinde * { visibility: visible; }
      #tab-gemeinde { position: absolute; inset: 0; display: block !important; padding: 0; }
      .no-print { display: none !important; }
      .gem-report-title { color:#000 !important; }
      .data-table, .data-table th, .data-table td { color:#000 !important; border:1px solid #999 !important; }
    }
```

- [ ] **Step 4: Regression prüfen**

Run: `npm test`
Expected: PASS (HTML/CSS berührt keine getestete Logik).

- [ ] **Step 5: Commit**

```bash
git add dashboard.html
git commit -m "feat(dashboard): Gemeinde-Tab (HTML + Print-CSS)"
```

---

### Task 4: `renderGemeinde` + State + CSV + Print + Verdrahtung

**Files:**
- Modify: `dashboard-app.js` (State, `renderGemeinde`, Listener, `renderAll`, zwei Init-Spots)

**Interfaces:**
- Consumes: `gemeindeReport` (Task 2), `fmtHoursDec` (Task 1), DOM aus Task 3, Helfer `fmtDateShort`/`escHtml`/`csvDL`.
- Produces: gerenderter Gemeinde-Bericht beim Laden, reaktive Von/Bis-Filter, CSV-Download, Druck/PDF.

- [ ] **Step 1: State-Variablen ergänzen** — in `dashboard-app.js` nach `let tlDayIdx = 0;` (Zeile ~113):

```javascript
    let gemeindeVon = null, gemeindeBis = null;
```

- [ ] **Step 2: `renderGemeinde` + Listener implementieren** — in `dashboard-app.js` nach `renderTimeline()` und dessen `tl-prev`/`tl-next`-Listenern (nach Zeile ~719) einfügen:

```javascript
    // ─── Gemeinde-Bericht ──────────────────────────────────────────────────────
    function renderGemeinde() {
      if (!DB || DB.days.length === 0) return;
      const von = document.getElementById('gem-von').value || DB.days[0];
      const bis = document.getElementById('gem-bis').value || DB.days[DB.days.length - 1];
      gemeindeVon = von; gemeindeBis = bis;

      const { rows, totals } = gemeindeReport(DB.by, von, bis);
      const title = `Wach- und Sanitätsstunden · ${fmtDateShort(von)} – ${fmtDateShort(bis)}`;
      const report = document.getElementById('gem-report');
      if (rows.length === 0) {
        report.innerHTML = `<div class="gem-report-title">${escHtml(title)}</div>` +
          `<div style="padding:18px;color:var(--text-3)">Keine beteiligten Personen im gewählten Zeitraum.</div>`;
        return;
      }
      const body = rows.map(r => `<tr>
          <td>${escHtml(r.person)}</td>
          <td>${fmtHoursDec(r.wachMs)} h</td>
          <td>${fmtHoursDec(r.saniMs)} h</td>
          <td>${fmtHoursDec(r.sumMs)} h</td>
        </tr>`).join('');
      report.innerHTML = `
        <div class="gem-report-title">${escHtml(title)}</div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Person</th><th>Wachstunden</th><th>Sanitätsstunden</th><th>Summe</th></tr></thead>
            <tbody>
              ${body}
              <tr class="total-row">
                <td>Gesamt</td>
                <td>${fmtHoursDec(totals.wachMs)} h</td>
                <td>${fmtHoursDec(totals.saniMs)} h</td>
                <td>${fmtHoursDec(totals.sumMs)} h</td>
              </tr>
            </tbody>
          </table>
        </div>`;
    }

    document.getElementById('gem-von').addEventListener('change', renderGemeinde);
    document.getElementById('gem-bis').addEventListener('change', renderGemeinde);
    document.getElementById('gem-print').addEventListener('click', () => window.print());
    document.getElementById('gem-csv').addEventListener('click', () => {
      if (!DB || DB.days.length === 0) return;
      const von = document.getElementById('gem-von').value || DB.days[0];
      const bis = document.getElementById('gem-bis').value || DB.days[DB.days.length - 1];
      const { rows, totals } = gemeindeReport(DB.by, von, bis);
      const out = [['Person', 'Wachstunden (h)', 'Sanitätsstunden (h)', 'Summe (h)']];
      for (const r of rows) out.push([r.person, fmtHoursDec(r.wachMs), fmtHoursDec(r.saniMs), fmtHoursDec(r.sumMs)]);
      out.push(['Gesamt', fmtHoursDec(totals.wachMs), fmtHoursDec(totals.saniMs), fmtHoursDec(totals.sumMs)]);
      csvDL(`lgc_gemeinde_${von}_${bis}.csv`, out);
    });
```

- [ ] **Step 3: In `renderAll` einbinden** — in `dashboard-app.js` (Zeile ~409/415) die Tab-Liste und die Render-Aufrufe ergänzen:

```javascript
    function renderAll() {
      ['overview','days','timeline','weeks','persons','export','gemeinde'].forEach(t => {
        document.getElementById(`${t}-empty`).style.display = 'none';
        document.getElementById(`${t}-data`).style.display  = '';
      });
      renderOverview();
      renderDay();
      renderTimeline();
      renderGemeinde();
      renderWeek();
      renderPersonFilter();
      renderPersonDetail();
    }
```

- [ ] **Step 4: Von/Bis-Vorbelegung an beiden Lade-Stellen** — in `dashboard-app.js` an den ZWEI Stellen mit `tlDayIdx = DB.days.length - 1;` (Zeile ~265 und ~1004) jeweils direkt darunter einfügen:

```javascript
      gemeindeVon = DB.days[0];
      gemeindeBis = DB.days[DB.days.length - 1];
      document.getElementById('gem-von').value = gemeindeVon;
      document.getElementById('gem-bis').value = gemeindeBis;
```

- [ ] **Step 5: Regressionstests laufen lassen**

Run: `npm test`
Expected: PASS (Logik-Suiten grün; `renderGemeinde`/CSV/Print sind DOM-Code und nicht test-abgedeckt — konsistent mit der bestehenden Dashboard-Teststrategie).

- [ ] **Step 6: Manuelle Sicht-Prüfung**

`dashboard.html` im Browser öffnen, echte `lgc_pif_*.json` laden, Tab „Gemeinde" öffnen. Erwartet: Tabelle mit nur Wach-/Sani-Beteiligten, Dezimalstunden, Gesamtzeile; Von/Bis filtert reaktiv; „CSV herunterladen" lädt `lgc_gemeinde_<von>_<bis>.csv`; „Drucken / Als PDF" zeigt im Druckdialog nur den Bericht.

- [ ] **Step 7: Commit**

```bash
git add dashboard-app.js
git commit -m "feat(dashboard): renderGemeinde + Von/Bis-Filter, CSV & Druck/PDF"
```

---

### Task 5: Changelog-Eintrag

**Files:**
- Modify: `CHANGELOG.md`

**Interfaces:**
- Produces: `## [Unreleased]`-Abschnitt, den der Release-Ablauf später in eine Versionsnummer umbenennt.

- [ ] **Step 1: Unreleased-Abschnitt ergänzen** — in `CHANGELOG.md` direkt nach der Einleitung (vor `## [1.4.4]`) einfügen:

```markdown
## [Unreleased]

### Hinzugefügt

- **Dashboard: Gemeinde-Bericht** (`dashboard.html`, `dashboard-app.js`): Neuer Tab
  „Gemeinde" listet für einen wählbaren Von/Bis-Zeitraum die beteiligten Personen mit
  Wachstunden, Sanitätsstunden und Summe (plus Gesamtzeile) auf — als druckbare Tabelle
  („Als PDF" über den Druckdialog) und CSV-Download. Neue reine Funktionen `gemeindeReport`
  und `fmtHoursDec`.

---
```

- [ ] **Step 2: Commit**

```bash
git add CHANGELOG.md
git commit -m "docs: Changelog für Gemeinde-Bericht"
```

---

## Self-Review

**1. Spec coverage:**
- Neuer Tab „Gemeinde", Von/Bis-Datumsfelder, vorbelegt mit geladenem Bereich → Task 3 (HTML) + Task 4 (Init/Listener). ✓
- Tabelle Person | Wachstunden | Sanitätsstunden | Summe, nur Beteiligte, alphabetisch, Gesamtzeile → Task 2 (Daten) + Task 4 (Render). ✓
- Dezimalstunden mit Komma, 2 Stellen → Task 1. ✓
- Überschrift mit Zeitraum → Task 4. ✓
- CSV via `csvDL`, `;`-Trenner, Komma-Dezimal, Dateiname mit Zeitraum → Task 4. ✓
- PDF via `@media print` + `window.print()` → Task 3 (CSS) + Task 4 (Button). ✓
- Feste Spaltenüberschriften „Wachstunden"/„Sanitätsstunden" → Task 4 (thead). ✓
- Reine, testbare Funktionen → Tasks 1-2 mit Tests. ✓
- Edge Cases: leerer Zeitraum/keine Beteiligten (Hinweis, Task 4), von > bis (leer, Task 2 Test), fehlende logTypes (`0` via `|| 0`, Task 2). ✓
- YAGNI: keine weiteren Spalten/Logo/PDF-Lib/Mehrjahr → nicht im Plan. ✓

**2. Placeholder scan:** Keine TBD/TODO; alle Code-Schritte vollständig.

**3. Type consistency:** `gemeindeReport`-Rückgabe `{ rows:[{person,wachMs,saniMs,sumMs}], totals:{wachMs,saniMs,sumMs} }` einheitlich in Tasks 2 & 4. `fmtHoursDec(ms)`→String durchgängig. DOM-IDs (`gem-von/gem-bis/gem-print/gem-csv/gem-report`, `gemeinde-empty/gemeinde-data`, `tab-gemeinde`) in Task 3 definiert, in Task 4 konsumiert. `renderAll` listet `'gemeinde'` und ruft `renderGemeinde()`. ✓

**Hinweis (bewusst):** Lädt man innerhalb derselben Session einen anderen Datensatz, werden `gem-von`/`gem-bis` an den Lade-Stellen (Task 4, Step 4) auf den neuen Bereich gesetzt — kein stale Filter.
