# Dashboard Tätigkeits-Anteile (ersetzt Korrelation) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** In der Dashboard-Übersicht die Pearson-Korrelation durch zwei club-weite Kennzahlen ersetzen: (A) prozentualer Anteil jeder Tätigkeit an der geleisteten Arbeit (ohne Anwesenheit, Summe 100%) und (B) je anwesenheitspflichtiger Tätigkeit deren Anteil an der Anwesenheit.

**Architecture:** Zwei reine Funktionen (`activityShares`, `attendanceCoverage`) rechnen auf den bereits vorhandenen club-weiten `totals`. `_buildCfgMap`/`T_INFO` werden um `requiresAnwesenheit` (aus `autoStartKeys`) erweitert. `renderActivityShares(totals)` ersetzt `renderCorrelation`; `pearsonR`/`renderCorrelation` werden entfernt.

**Tech Stack:** Vanilla JS, kein Build. Tests: `tests/test_dashboard.html` (Harness `suite`/`eq`/`ok`), headless via `npm test`.

Spec: `docs/superpowers/specs/2026-05-31-dashboard-activity-shares-design.md`

---

## File Structure

| Datei | Änderung |
|---|---|
| `dashboard-app.js` | reine `activityShares`/`attendanceCoverage`; `renderActivityShares`; `_buildCfgMap`+`T_INFO` um `requiresAnwesenheit`; `pearsonR`/`renderCorrelation` entfernen; Aufruf in `renderOverview` |
| `dashboard.html` | `#corr-section`-Inhalt entschlacken (Titel kommt aus dem Renderer) |
| `tests/test_dashboard.html` | Tests für `activityShares` + `attendanceCoverage` (Funktionskopien wie im Editor-Test) |

**Verifizierte Fakten:**
- `dashboard-app.js`: `renderOverview` (Z. 387) baut `totals[typ]` (club-weit). `renderCorrelation` (Z. 470) wird Z. 452 aufgerufen; `pearsonR` Z. 458. `_buildCfgMap` (Z. 54) speichert `{label,main,dim,order}` aus den Typ-Konfig-Objekten `t` (die u. a. `t.autoStartKeys` haben können). `buildTypeList` (Z. 69) füllt `T_INFO[lt] = {label,main,dim}`.
- `dashboard.html:406-409`: `<div id="corr-section" style="display:none"><div class="section-title">Korrelation mit Anwesenheit</div><div class="corr-grid" id="corr-grid"></div></div>`. CSS-Klassen `.corr-item/.corr-bar-wrap/.corr-bar/.corr-val/.corr-label/.corr-grid` existieren.
- `tests/test_dashboard.html`: Harness `suite(name)`, `eq(desc, expected, actual)`, `ok(desc, bool)`; Tests laufen inline, `render()` setzt `#summary` auf `all-pass`/`has-fail`.

**Testlauf:** `npm test` (headless). Einzeln: `tests/test_dashboard.html` im Browser.

---

## Task 1: Reine Funktionen `activityShares` + `attendanceCoverage` (TDD)

**Files:**
- Modify: `tests/test_dashboard.html` (Funktionskopien + neue Suite vor `render();`)
- Modify: `dashboard-app.js` (Funktionen nahe `renderOverview`, ~Z. 386)

- [ ] **Step 1: Tests in `tests/test_dashboard.html` einfügen** (vor dem abschließenden `render();`):

```js
suite('activityShares – Anteil je Tätigkeit (ohne Anwesenheit)');
(() => {
  const H = 3600000;
  // Anwesenheit 10h, wachdienst 6h, sanitaetsdienst 2h, helfer 2h → Basis 10h
  const totals = { anwesenheit: 10*H, wachdienst: 6*H, sanitaetsdienst: 2*H, helfer: 2*H };
  const types = ['anwesenheit','wachdienst','sanitaetsdienst','helfer'];
  const s = activityShares(totals, types);
  eq('anwesenheit nicht enthalten', false, s.some(x => x.type === 'anwesenheit'));
  eq('3 Tätigkeiten', 3, s.length);
  eq('Summe = 100', 100, Math.round(s.reduce((a,b) => a + b.pct, 0)));
  eq('absteigend sortiert (wachdienst zuerst)', 'wachdienst', s[0].type);
  eq('wachdienst 60%', 60, Math.round(s[0].pct));

  // Typ mit 0 h wird ausgelassen
  const s2 = activityShares({ anwesenheit: 5*H, wachdienst: 5*H, helfer: 0 }, ['anwesenheit','wachdienst','helfer']);
  eq('0h-Typ ausgelassen', 1, s2.length);
  eq('wachdienst 100%', 100, Math.round(s2[0].pct));

  // keine Tätigkeits-Stunden → leer
  eq('nur Anwesenheit → leer', 0, activityShares({ anwesenheit: 5*H }, ['anwesenheit']).length);
})();

suite('attendanceCoverage – pflichtige Tätigkeiten vs. Anwesenheit');
(() => {
  const H = 3600000;
  const totals = { anwesenheit: 10*H, wachdienst: 6*H, sanitaetsdienst: 3*H, verwaltung: 4*H };
  const types = ['anwesenheit','wachdienst','sanitaetsdienst','verwaltung'];
  const requiresAnw = t => t === 'wachdienst' || t === 'sanitaetsdienst';
  const c = attendanceCoverage(totals, types, requiresAnw);
  eq('nur pflichtige Typen (2)', 2, c.length);
  eq('verwaltung nicht enthalten', false, c.some(x => x.type === 'verwaltung'));
  eq('wachdienst 60% der Anwesenheit', 60, Math.round(c.find(x => x.type === 'wachdienst').pct));
  eq('sanitaetsdienst 30%', 30, Math.round(c.find(x => x.type === 'sanitaetsdienst').pct));

  // Anwesenheit 0 → leer
  eq('Anwesenheit 0 → leer', 0, attendanceCoverage({ anwesenheit: 0, wachdienst: 3*H }, ['anwesenheit','wachdienst'], () => true).length);

  // Quote > 100% möglich (Typ-Stunden > Anwesenheit), nicht gedeckelt im Wert
  const c2 = attendanceCoverage({ anwesenheit: 2*H, wachdienst: 3*H }, ['anwesenheit','wachdienst'], () => true);
  eq('Quote 150% nicht gedeckelt', 150, Math.round(c2[0].pct));
})();
```

- [ ] **Step 2: Funktionskopien in den Funktions-unter-Test-Bereich von `tests/test_dashboard.html` einfügen** (z. B. direkt vor dem ersten `suite(...)`-Aufruf):

```js
function activityShares(totals, types) {
  const base = types.reduce((s, t) => t === 'anwesenheit' ? s : s + (totals[t] || 0), 0);
  if (base <= 0) return [];
  return types
    .filter(t => t !== 'anwesenheit' && (totals[t] || 0) > 0)
    .map(t => ({ type: t, pct: (totals[t] || 0) / base * 100 }))
    .sort((a, b) => b.pct - a.pct);
}
function attendanceCoverage(totals, types, requiresAnw) {
  const anwMs = totals['anwesenheit'] || 0;
  if (anwMs <= 0) return [];
  return types
    .filter(t => requiresAnw(t) && (totals[t] || 0) > 0)
    .map(t => ({ type: t, pct: (totals[t] || 0) / anwMs * 100 }))
    .sort((a, b) => b.pct - a.pct);
}
```

- [ ] **Step 3: `npm test` ausführen** — Erwartung: alle Suiten grün inkl. der zwei neuen; `test_dashboard.html` vollständig grün, Exit 0.
(Strikt-TDD: Tests vor den Funktionen einfügen → rot `activityShares is not defined`, dann Funktionen ergänzen → grün.)

- [ ] **Step 4: Dieselben zwei Funktionen 1:1 in `dashboard-app.js` einfügen** — direkt vor `function renderOverview()` (~Z. 386), byte-identische Körper wie Step 2.

- [ ] **Step 5: `npm test` (grün) + Commit**

```bash
git add tests/test_dashboard.html dashboard-app.js
git commit -m "feat(dashboard): activityShares + attendanceCoverage (reine Kennzahl-Funktionen)"
```

---

## Task 2: `requiresAnwesenheit` aus Typ-Konfig ableiten

**Files:**
- Modify: `dashboard-app.js` (`_buildCfgMap` Z. 54-58, `buildTypeList` Z. 80-85)

> Verifiziere zuerst die Datenquelle, dann verdrahte das Flag. Die pure Logik ist schon in Task 1 getestet; hier geht es um die Herkunft des `requiresAnw`-Flags.

- [ ] **Step 1: Quelle prüfen** — feststellen, ob die Typ-Konfig im Dashboard `autoStartKeys` enthält. Im Browser `dashboard.html` öffnen (oder Konsole) und prüfen:
  `JSON.parse(localStorage.getItem('lgc_type_config')||'[]')` — enthalten die Einträge ein Feld `autoStartKeys`?
  Ebenso `CONFIG.types` (falls geladen). Notiere das Ergebnis im Report.

- [ ] **Step 2: `_buildCfgMap` erweitern** — in `dashboard-app.js` Z. 57:

```js
        CFG_TYPE_MAP[t.logType] = { label: t.label, main: c.main, dim: c.dim, order: i };
```
ersetzen durch:
```js
        CFG_TYPE_MAP[t.logType] = {
          label: t.label, main: c.main, dim: c.dim, order: i,
          requiresAnwesenheit: Array.isArray(t.autoStartKeys) && t.autoStartKeys.includes('anwesenheit'),
        };
```

- [ ] **Step 3: `requiresAnwesenheit` in `T_INFO` durchreichen** — in `buildTypeList` (Z. 84) die Zeile

```js
        T_INFO[lt] = { label: cfg?.label || KNOWN_LABELS[lt] || lt, main: c.main, dim: c.dim };
```
ersetzen durch:
```js
        T_INFO[lt] = {
          label: cfg?.label || KNOWN_LABELS[lt] || lt, main: c.main, dim: c.dim,
          requiresAnwesenheit: !!cfg?.requiresAnwesenheit,
        };
```

- [ ] **Step 4: Fallback nur falls Quelle keine `autoStartKeys` führt** — wenn Step 1 ergab, dass `autoStartKeys` **nirgends** verfügbar ist, zusätzlich nach `_buildCfgMap` eine feste Pflicht-Menge anwenden. Direkt nach den beiden `_buildCfgMap`-Aufrufen (nach Z. 67) einfügen:

```js
    // Fallback: wenn die Typ-Konfig keine autoStartKeys liefert, gelten diese Typen als anwesenheitspflichtig
    if (!Object.values(CFG_TYPE_MAP).some(c => c.requiresAnwesenheit)) {
      for (const lt of ['wachdienst', 'sanitaetsdienst', 'helfer']) {
        if (CFG_TYPE_MAP[lt]) CFG_TYPE_MAP[lt].requiresAnwesenheit = true;
      }
    }
```
Wenn `autoStartKeys` vorhanden ist (Regelfall), diesen Block **weglassen**.

- [ ] **Step 5: `npm test`** — keine Regression (Z. 84/57 sind nicht testabgedeckt, aber dürfen nichts brechen). Exit 0.

- [ ] **Step 6: Commit**

```bash
git add dashboard-app.js
git commit -m "feat(dashboard): requiresAnwesenheit aus autoStartKeys in Typ-Info"
```

---

## Task 3: Korrelation entfernen, `renderActivityShares` einbauen, Markup anpassen

**Files:**
- Modify: `dashboard-app.js` (`pearsonR`+`renderCorrelation` entfernen ~Z. 458-494; `renderActivityShares` neu; Aufruf Z. 452)
- Modify: `dashboard.html` (`#corr-section` Z. 406-409)

- [ ] **Step 1: `pearsonR` und `renderCorrelation` entfernen** — in `dashboard-app.js` die komplette Funktion `pearsonR(xs, ys)` (Z. 458-468) sowie `renderCorrelation(ptotals)` (Z. 470-494) löschen.

- [ ] **Step 2: `renderActivityShares` einfügen** (an die Stelle der gelöschten Funktionen):

```js
function renderActivityShares(totals) {
  const sec = document.getElementById('corr-section');
  const shares   = activityShares(totals, TYPES);
  const coverage = attendanceCoverage(totals, TYPES, lt => !!T_INFO[lt]?.requiresAnwesenheit);
  if (shares.length === 0 && coverage.length === 0) { sec.style.display = 'none'; return; }

  const bar = (lt, pct) => `
    <div class="corr-item" style="${tStyle(lt)}">
      <div class="corr-label">${escHtml(T_INFO[lt]?.label || lt)}</div>
      <div class="corr-bar-wrap">
        <div class="corr-bar" style="width:${Math.min(pct, 100)}%;background:var(--type-color)"></div>
      </div>
      <div class="corr-val">${Math.round(pct)}&#x202F;%</div>
    </div>`;

  let html = '';
  if (shares.length) {
    html += `<div class="section-title">Tätigkeits-Anteile (ohne Anwesenheit)</div>
      <div class="corr-grid">${shares.map(s => bar(s.type, s.pct)).join('')}</div>`;
  }
  if (coverage.length) {
    html += `<div class="section-title">Anteil an der Anwesenheit</div>
      <div class="corr-grid">${coverage.map(c => bar(c.type, c.pct)).join('')}</div>`;
  }
  sec.innerHTML = html;
  sec.style.display = '';
}
```

- [ ] **Step 3: Aufruf in `renderOverview` umstellen** — die Zeile (Z. 452)

```js
      // Korrelation mit Anwesenheit
      renderCorrelation(ptotals);
```
ersetzen durch:
```js
      // Tätigkeits-Anteile + Anwesenheits-Abdeckung
      renderActivityShares(totals);
```
(`totals` ist in `renderOverview` im Scope, Z. 389.)

- [ ] **Step 4: `dashboard.html`-Markup entschlacken** — den Block (Z. 406-409)

```html
      <div id="corr-section" style="display:none">
        <div class="section-title">Korrelation mit Anwesenheit</div>
        <div class="corr-grid" id="corr-grid"></div>
      </div>
```
ersetzen durch:
```html
      <div id="corr-section" style="display:none"></div>
```
(Den Titel und die Grids erzeugt jetzt `renderActivityShares`. Die `.corr-*`-CSS-Klassen bleiben erhalten und werden weiterverwendet.)

- [ ] **Step 5: `npm test`** — `test_dashboard.html` grün, keine Regression, Exit 0. (`renderActivityShares` ist DOM-gebunden und wird nicht headless unit-getestet; die pure Logik ist via Task 1 abgedeckt.)

- [ ] **Step 6: Manuelle Verifikation (Smoke)** — `dashboard.html` im Browser öffnen, Daten laden (Cloud/Ordner): In der Übersicht erscheinen statt der Korrelation zwei Blöcke — „Tätigkeits-Anteile (ohne Anwesenheit)" (Balken summieren sich zu 100%) und „Anteil an der Anwesenheit" (nur Wachdienst/Sanitätsdienst/Helfer). Keine `renderCorrelation`-Fehler in der Konsole.

- [ ] **Step 7: Commit**

```bash
git add dashboard-app.js dashboard.html
git commit -m "feat(dashboard): Korrelation durch Tätigkeits-Anteile + Anwesenheits-Abdeckung ersetzen"
```

---

## Task 4: Changelog + Release-Vorbereitung

**Files:**
- Modify: `CHANGELOG.md`

- [ ] **Step 1: Changelog-Eintrag** — in `CHANGELOG.md` nach der `---`-Zeile (vor dem neuesten Release-Abschnitt) einfügen:

```markdown
## [Unreleased]

### Geändert

- **Dashboard-Übersicht: Korrelation durch Tätigkeits-Anteile ersetzt**
  (`dashboard-app.js`): Statt der personenübergreifenden Pearson-Korrelation zeigt die
  Übersicht jetzt zwei club-weite Kennzahlen: (A) prozentualer Anteil jeder Tätigkeit an
  der geleisteten Arbeit (ohne Anwesenheit, Summe 100%) und (B) je anwesenheitspflichtiger
  Tätigkeit (Wachdienst/Sanitätsdienst/Helfer) deren Anteil an der Anwesenheit. Neue reine
  Funktionen `activityShares` und `attendanceCoverage`.

---
```

- [ ] **Step 2: `npm test`** — alle Suiten grün, Exit 0.

- [ ] **Step 3: Commit**

```bash
git add CHANGELOG.md
git commit -m "docs: Changelog für Dashboard Tätigkeits-Anteile"
```

- [ ] **Step 4: Release (separat, vom Nutzer ausgelöst)** — Branch nach `main` mergen und über `lifeguardclock-release` veröffentlichen (Versionsbump macht das Skill). Nicht Teil der automatischen Ausführung.

---

## Self-Review (durchgeführt)

- **Spec-Abdeckung:** Metrik A → Task 1 (`activityShares`) + Task 3 (Render); Metrik B → Task 1 (`attendanceCoverage`) + Task 2 (`requiresAnwesenheit`-Quelle/Fallback) + Task 3 (Render); Korrelation entfernen + ≥3-Gate weg → Task 3; Markup → Task 3; autoStartKeys-Risiko/Fallback → Task 2; Tests → Task 1; Release → Task 4. Vollständig.
- **Platzhalter:** keine — alle Schritte mit konkretem Code.
- **Konsistenz:** `activityShares(totals, types)` und `attendanceCoverage(totals, types, requiresAnw)` identisch in Test (Task 1 Step 2) und `dashboard-app.js` (Task 1 Step 4); `renderActivityShares` (Task 3) nutzt beide und `T_INFO[lt].requiresAnwesenheit` (Task 2). `totals` als gemeinsame Datenquelle durchgängig.
