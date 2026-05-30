# npm test Headless-Runner – Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `npm test` führt alle fünf `tests/test_*.html`-Suiten headless aus und endet mit korrektem Exit-Code, ohne die Testdateien zu verändern.

**Architecture:** Ein kleines Node-ESM-Skript (`run-tests.mjs`) steuert via `puppeteer-core` einen bereits installierten Edge/Chrome (kein Browser-Download), lädt jede Suite per `file://` und liest das vorhandene Ende-Signal `#summary.all-pass`/`#summary.has-fail` aus. `package.json` verdrahtet `npm test`.

**Tech Stack:** Node 24, npm 11, `puppeteer-core` (^23), installierter Chromium-Browser (Edge/Chrome).

Spec: `docs/superpowers/specs/2026-05-30-npm-test-runner-design.md`

---

## File Structure

| Datei | Verantwortung |
|---|---|
| `package.json` | neu — `npm test`-Script + Dev-Dependency `puppeteer-core` |
| `run-tests.mjs` | neu — Browser finden, Suiten laden, `#summary` auswerten, Exit-Code |
| `.gitignore` | `node_modules/` ergänzen |
| `README.md` | Tests-Abschnitt: `npm test` + Browser-Alternative |
| `CLAUDE.md` | Hinweis, dass `npm test` headless läuft + Browser-Alternative |

**Harness-Fakten (bestätigt in allen 5 Dateien):**
- `<div id="summary">` wird am Ende gesetzt: `className = failed === 0 ? 'all-pass' : 'has-fail'`, Text `"<N> passed, <M> failed — <T> total"`.
- Einzelergebnisse: `<div class="result pass">` bzw. `<div class="result fail">` mit Text `✓ name` / `✗ name — fehlermeldung`.
- Keine Änderung an den Testdateien nötig.

---

## Task 1: package.json, .gitignore, Dependency-Installation

**Files:**
- Create: `package.json`
- Modify: `.gitignore`

- [ ] **Step 1: `package.json` anlegen**

```json
{
  "name": "lifeguardclock",
  "private": true,
  "scripts": {
    "test": "node run-tests.mjs"
  },
  "devDependencies": {
    "puppeteer-core": "^23.0.0"
  }
}
```

Bewusst ohne `version`-Feld (`private: true`), um keine vierte zu pflegende Versionsnummer einzuführen.

- [ ] **Step 2: `node_modules/` in `.gitignore` ergänzen** — am Ende der Datei einen Block anhängen:

```gitignore

# Node (nur Dev: Test-Runner-Abhängigkeiten)
node_modules/
```

- [ ] **Step 3: Dependency installieren**

Run: `npm install`
Expected: `puppeteer-core` wird installiert, `package-lock.json` und `node_modules/` entstehen, kein Browser-Download. Keine Fehler (Warnungen zu fehlendem `version` o. ä. sind ok).

- [ ] **Step 4: Verifizieren, dass node_modules ignoriert ist**

Run: `git status --porcelain`
Expected: `package.json`, `package-lock.json` und die `.gitignore`-Änderung erscheinen; **`node_modules/` erscheint NICHT**.

- [ ] **Step 5: Commit**

```bash
git add package.json package-lock.json .gitignore
git commit -m "build: package.json + puppeteer-core Dev-Dependency für npm test"
```

---

## Task 2: run-tests.mjs (Headless-Runner)

**Files:**
- Create: `run-tests.mjs`

- [ ] **Step 1: `run-tests.mjs` anlegen** mit exakt diesem Inhalt:

```js
// run-tests.mjs — Headless-Runner für die tests/test_*.html-Suiten.
// Steuert einen installierten Chromium-Browser via puppeteer-core und liest
// das vorhandene #summary-Ende-Signal jeder Seite aus.
// Exit 0 = alle Suiten grün, Exit 1 = mindestens ein Fehlschlag.
import { readdirSync, existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import puppeteer from 'puppeteer-core';

const __dirname = dirname(fileURLToPath(import.meta.url));
const TESTS_DIR = join(__dirname, 'tests');
const PAGE_TIMEOUT_MS = 30000;

// Installierten Browser finden (kein Download). PUPPETEER_EXECUTABLE_PATH hat Vorrang.
function findBrowser() {
  const candidates = [
    process.env.PUPPETEER_EXECUTABLE_PATH,
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  ].filter(Boolean);
  return candidates.find(p => existsSync(p)) || null;
}

async function runFile(browser, file) {
  const page = await browser.newPage();
  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push(e.message));
  const url = pathToFileURL(join(TESTS_DIR, file)).href;
  try {
    await page.goto(url, { waitUntil: 'load', timeout: PAGE_TIMEOUT_MS });
    await page.waitForSelector('#summary.all-pass, #summary.has-fail', { timeout: PAGE_TIMEOUT_MS });
    const res = await page.evaluate(() => {
      const sum = document.getElementById('summary');
      return {
        passed: sum.classList.contains('all-pass'),
        summary: sum.textContent.trim(),
        fails: [...document.querySelectorAll('.result.fail')].map(e => e.textContent.trim()),
      };
    });
    if (pageErrors.length) {
      return { file, ok: false, summary: 'Uncaught: ' + pageErrors.join('; '), fails: pageErrors };
    }
    return { file, ok: res.passed, summary: res.summary, fails: res.fails };
  } catch (e) {
    return { file, ok: false, summary: `Fehler/Timeout: ${e.message}`, fails: [] };
  } finally {
    await page.close();
  }
}

const exe = findBrowser();
if (!exe) {
  console.error('Kein Browser gefunden. Edge/Chrome installieren oder PUPPETEER_EXECUTABLE_PATH setzen.');
  process.exit(1);
}

const files = readdirSync(TESTS_DIR).filter(f => /^test_.*\.html$/.test(f)).sort();
if (files.length === 0) {
  console.error(`Keine test_*.html in ${TESTS_DIR} gefunden.`);
  process.exit(1);
}

const browser = await puppeteer.launch({ executablePath: exe, headless: 'new', args: ['--no-sandbox'] });
let allOk = true;
for (const f of files) {
  const r = await runFile(browser, f);
  allOk = allOk && r.ok;
  console.log(`${r.ok ? '✓' : '✗'} ${f} — ${r.summary}`);
  if (!r.ok) r.fails.forEach(t => console.log(`    • ${t}`));
}
await browser.close();
console.log(allOk ? '\nAlle Suiten grün.' : '\nFehlschläge vorhanden.');
process.exit(allOk ? 0 : 1);
```

- [ ] **Step 2: Runner ausführen (Erfolgspfad)**

Run: `npm test`
Expected: fünf Zeilen, jede beginnt mit `✓` und einem `<N> passed, 0 failed`-Summary (z. B. `✓ test_admin.html — 38 passed, 0 failed — 38 total`); Abschluss `Alle Suiten grün.`; Exit-Code 0.

- [ ] **Step 3: Exit-Code prüfen**

Run (PowerShell): `npm test; "exit=$LASTEXITCODE"`
Expected: letzte Zeile `exit=0`.

- [ ] **Step 4: Commit**

```bash
git add run-tests.mjs
git commit -m "test: headless Runner run-tests.mjs (puppeteer-core)"
```

---

## Task 3: Fehlschlag-Pfad verifizieren (Exit-Code 1)

> Stellt sicher, dass `npm test` bei echten Fehlern korrekt bricht. Temporäre Änderung, die wieder zurückgenommen wird — **kein Commit der Bruchstelle**.

**Files:**
- Temporär: `tests/test_admin.html` (Änderung wird rückgängig gemacht)

- [ ] **Step 1: Einen Test gezielt brechen** — in `tests/test_admin.html` in der ersten `await test(...)`-Assertion einen falschen Erwartungswert einfügen, z. B. die `genOtp`-Längenprüfung von `6` auf `7` ändern:

```js
  assertEqual(pin.length, 7, 'PIN soll 6 Stellen haben');
```

- [ ] **Step 2: Runner ausführen, Fehlschlag erwarten**

Run (PowerShell): `npm test; "exit=$LASTEXITCODE"`
Expected: `✗ test_admin.html — … 1 failed …`, darunter eine `• ✗ …`-Zeile mit dem Fehler; Abschluss `Fehlschläge vorhanden.`; letzte Zeile `exit=1`.

- [ ] **Step 3: Bruchstelle zurücknehmen**

Run: `git checkout -- tests/test_admin.html`
Expected: Datei ist wieder im Originalzustand.

- [ ] **Step 4: Erneut grün gegenprüfen**

Run (PowerShell): `npm test; "exit=$LASTEXITCODE"`
Expected: alle `✓`, `exit=0`.

- [ ] **Step 5: Sicherstellen, dass nichts Kaputtes committet wurde**

Run: `git status --porcelain`
Expected: keine Änderung an `tests/test_admin.html` (nur ggf. unbezogene, vorbestehende Untracked-Dateien).

(Kein Commit in dieser Task — sie ist reine Verifikation.)

---

## Task 4: Dokumentation aktualisieren

**Files:**
- Modify: `README.md` (Abschnitt „Tests", um Zeile 184–194)
- Modify: `CLAUDE.md` (Abschnitt „Tests")

- [ ] **Step 1: README Tests-Abschnitt anpassen** — die Zeile

```markdown
Kein Test-Runner nötig — direkt als HTML-Datei öffnen.
```

ersetzen durch:

```markdown
Ausführen entweder headless über alle Suiten:

```powershell
npm install   # einmalig
npm test      # startet installierten Edge/Chrome via puppeteer-core, Exit-Code 0/1
```

…oder einzeln durch direktes Öffnen der jeweiligen `tests/test_*.html` im Browser
(unverändert möglich, kein Runner nötig).
```

- [ ] **Step 2: CLAUDE.md Tests-Abschnitt ergänzen** — direkt nach der Zeile

```markdown
Canonical test command:
`npm test`
```

folgenden Absatz einfügen:

```markdown

`npm test` führt alle `tests/test_*.html`-Suiten headless aus (`run-tests.mjs`
via `puppeteer-core`, steuert den installierten Edge/Chrome — kein
Browser-Download). Einmalig `npm install` nötig. Alternativ lassen sich einzelne
`tests/test_*.html` weiterhin direkt im Browser öffnen.
```

- [ ] **Step 3: README-Tests headless gegenprüfen** (Doku stimmt mit Verhalten überein)

Run: `npm test`
Expected: alle Suiten grün, Exit 0.

- [ ] **Step 4: Commit**

```bash
git add README.md CLAUDE.md
git commit -m "docs: npm test (headless Runner) in README und CLAUDE.md dokumentieren"
```

---

## Self-Review (durchgeführt)

- **Spec-Abdeckung:** package.json → Task 1; run-tests.mjs (Browser-Resolve, file://, #summary-Auswertung, pageerror/Timeout, Exit-Code) → Task 2; Fehlschlag-Exit-Code → Task 3 (von Spec „Exit 1 bei Fehlschlag" abgeleitet); .gitignore → Task 1; README/CLAUDE.md → Task 4. Vollständig.
- **Platzhalter:** keine — alle Code-/Doku-Schritte enthalten konkreten Inhalt.
- **Konsistenz:** Selektor `#summary.all-pass, #summary.has-fail` und `.result.fail` entsprechen dem real gerenderten DOM (`result pass|fail`, `summary`-Klassen) in allen fünf Dateien. `npm test` → `node run-tests.mjs` konsistent zwischen package.json und Plan.
