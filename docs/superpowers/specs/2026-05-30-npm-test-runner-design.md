# Design: `npm test` Headless-Runner

**Datum:** 2026-05-30
**Status:** Freigegeben (Design), Implementierungsplan folgt

## Problem

`CLAUDE.md` nennt `npm test` als kanonisches Testkommando, aber es existiert
weder ein `package.json` noch ein Test-Runner. Die fünf Test-Suiten sind
browser-basierte HTML-Seiten (`tests/test_*.html`) mit einer kleinen, in jeder
Datei eingebetteten Harness (`suite`/`test`/`assert`). Sie werden manuell im
Browser geöffnet. Automatische Ausführung (z. B. vor einem Release oder durch
einen Agenten) ist dadurch nicht möglich; die `npm test`-Angabe ist irreführend.

## Ziel

`npm test` führt alle fünf Suiten **headless** aus und endet mit korrektem
Exit-Code (0 = alle grün, 1 = mind. ein Fehlschlag). Die HTML-Seiten bleiben
unverändert auch einzeln im Browser öffenbar.

## Randbedingungen

- Das Projekt ist bewusst dependency-/build-frei. Footprint minimal halten.
- Node 24 / npm 11 sind vorhanden. Edge **und** Chrome sind installiert.
- **Keine** Änderung an den Test-Harnesses oder Testfällen.

## Schlüssel-Erkenntnis (Ende-Signal)

Alle fünf Dateien setzen am Ende der asynchronen Testläufe
`document.getElementById('summary').className` auf `all-pass` (alle grün) bzw.
`has-fail` (mind. ein Fehler). Dieses bereits vorhandene Signal nutzt der Runner
zur Ende-Erkennung und Ergebnisauswertung — ohne die Testdateien anzufassen.

Belegt in: `test_admin.html`, `test_LifeguardClock.html`, `test_editor.html`,
`test_dashboard.html`, `test_sw.html` (jeweils `<div id="summary">` +
`sum.className = failed === 0 ? 'all-pass' : 'has-fail'`).

## Lösung

### Komponenten

**1. `package.json` (neu, minimal)**

```json
{
  "name": "lifeguardclock",
  "private": true,
  "scripts": { "test": "node run-tests.mjs" },
  "devDependencies": { "puppeteer-core": "^23" }
}
```

Bewusst **ohne `version`-Feld** (`private: true`), damit keine vierte
Versionsnummer entsteht, die beim Release mitgepflegt werden müsste
(neben `version.js`, `make-release.ps1`, `README.md`).

`puppeteer-core` (nicht `puppeteer`) lädt **keinen** eigenen Browser herunter,
sondern steuert einen installierten Chromium-basierten Browser.

**2. `run-tests.mjs` (neu, Node-ESM)**

Ablauf:
1. **Browser-Pfad auflösen**, Reihenfolge:
   `process.env.PUPPETEER_EXECUTABLE_PATH` →
   Edge `C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe` →
   Chrome `C:\Program Files\Google\Chrome\Application\chrome.exe`.
   Existiert keiner: mit klarer Fehlermeldung abbrechen (Exit 1).
2. `puppeteer-core` headless starten (`headless: 'new'`, `--no-sandbox`).
3. Alle `tests/test_*.html` ermitteln (sortiert) und nacheinander per `file://`
   öffnen.
4. Pro Seite auf den Selektor `#summary.all-pass, #summary.has-fail` warten
   (Timeout 30 s).
5. Ergebnis je Seite auslesen: `#summary`-Text (enthält Zähler) + Klasse;
   bei `has-fail` die einzelnen `.result.fail`-Texte einsammeln und ausgeben.
6. **Absicherung:** `page.on('pageerror')` und Timeout werten die Datei als
   Fehlschlag (statt Hänger / stillem Durchlauf).
7. Browser schließen. Gesamt-Exit-Code: 0 wenn alle Dateien `all-pass`, sonst 1.

Ausgabe je Datei eine Zeile (z. B. `✓ test_admin.html — 30/30`), bei Fehlern
zusätzlich die betroffenen Testnamen; am Ende eine Gesamtzeile.

**3. `.gitignore`**

`node_modules/` ergänzen.

**4. Dokumentation**

- `README.md`, Abschnitt „Tests": ergänzen, dass `npm test` alle Suiten
  headless ausführt — **oder** weiterhin einzelne `tests/test_*.html` direkt im
  Browser geöffnet werden können. `npm install` einmalig nötig.
- `CLAUDE.md`: `npm test` ist bereits als kanonisch genannt und wird damit
  zutreffend; ein Hinweis auf den Browser-Weg als Alternative wird ergänzt.

### Bewusst NICHT enthalten (YAGNI)

- Kein CI/GitHub-Action.
- Kein lokaler Webserver — `file://` genügt (entspricht dem manuellen Öffnen).
- Keine Umstellung der Test-Harness oder der Testfälle.
- Keine eigene Browser-Installation (kein volles `puppeteer`/Playwright).

## Datenfluss

`npm test` → `node run-tests.mjs` → puppeteer-core startet installierten
Browser → lädt `file://…/tests/test_X.html` → Harness läuft → setzt
`#summary`-Klasse → Runner liest Klasse/Text → aggregiert → Exit-Code.

## Fehlerbehandlung

| Fall | Verhalten |
|---|---|
| Kein Browser gefunden | Abbruch mit Hinweis auf `PUPPETEER_EXECUTABLE_PATH`, Exit 1 |
| Seite wirft Uncaught Error | Datei gilt als Fehlschlag |
| Kein `#summary` binnen 30 s | Timeout → Fehlschlag |
| Mind. eine Datei `has-fail` | Gesamt-Exit 1, Details ausgegeben |

## Betroffene Dateien

| Datei | Änderung |
|---|---|
| `package.json` | neu |
| `run-tests.mjs` | neu |
| `.gitignore` | `node_modules/` ergänzen |
| `README.md` | Tests-Abschnitt |
| `CLAUDE.md` | Hinweis Browser-Alternative |

## Erfolgskriterium

Einmalig `npm install`, danach `npm test`: alle fünf Suiten laufen headless,
Konsolenausgabe je Suite, Exit-Code 0 bei Erfolg / 1 bei Fehlschlag. Die
HTML-Seiten bleiben unverändert einzeln im Browser öffenbar.

## Risiken / offene Punkte

- `puppeteer-core` muss CDP-kompatibel mit dem installierten Browser sein; bei
  aktuellen Edge/Chrome-Versionen unkritisch. Notausgang: `PUPPETEER_EXECUTABLE_PATH`.
- `file://`-Origin: die Suiten laufen heute manuell im Browser unter `file://`
  fehlerfrei (reine Unit-Tests, kein Netz nötig), daher ist `file://` im Runner
  ausreichend; ein Webserver wäre nur bei künftigen netz-/origin-abhängigen
  Tests nötig.
