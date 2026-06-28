# Design: Editor-Tabellenansicht immer chronologisch sortiert

**Datum:** 2026-06-28
**Status:** Entwurf, vom Nutzer freigegeben (Brainstorming)
**Betroffene Dateien:** `editor-app.js`, `tests/test_editor.html`

## Ziel

Die Tabellenansicht im Editor zeigt die Einträge durchgehend **aufsteigend nach
Stempelzeit** (älteste zuerst) — auch direkt nach dem Laden einer Datei/Cloud, ohne
Bedienelement.

## Ausgangslage

- Beim Laden übernimmt `loadFile` (`editor-app.js:901`) das Log in **Dateireihenfolge**
  (`normalizeLogEntries` sortiert nicht). Die Tabelle (`visibleLog` → `renderTable`) zeigt
  genau diese Reihenfolge.
- Erst `commit()` (`editor-app.js:1653`) sortiert `logData.log` nach jeder Änderung
  aufsteigend nach Zeitstempel. Direkt nach dem Laden ist die Tabelle daher oft unsortiert
  und springt nach der ersten Bearbeitung um.

## Verhalten

- Die **Tabellenansicht** ist immer aufsteigend nach `zeitstempel` sortiert (älteste oben).
- Bei **gleichem Zeitstempel** bleibt die bisherige relative Reihenfolge erhalten
  (stabile Sortierung).
- Reine **Anzeige-Sortierung**: die gespeicherten Daten (`logData.log`) bleiben
  unverändert; Bearbeiten/Speichern erfolgt über die Eintrags-`id`, nicht über die
  Zeilenposition, und ist nicht betroffen.
- Betrifft **nur die Tabelle**: Die Sortierung wird in `renderTable` angewandt, nicht in
  `visibleLog()`. `visibleLog()` wird auch von `renderTimeline` (`editor-app.js:2006`)
  genutzt und bleibt unverändert; Timeline und Validierungs-Panel bleiben unberührt.

## Umsetzung

### Reine, testbare Funktion

- `sortByTimestamp(entries)` → **neues** Array, aufsteigend nach `zeitstempel`
  (`new Date(a.zeitstempel) - new Date(b.zeitstempel)`). Mutiert die Eingabe nicht
  (`[...entries].sort(...)`). Stabil bei gleichem Zeitstempel (V8/ES2019-Sort ist stabil).
- Da das Dashboard/Editor-Projekt reine Funktionen 1:1 in der Test-Datei spiegelt, kommt
  `sortByTimestamp` identisch in `editor-app.js` UND `tests/test_editor.html`.

### Einbindung

- `renderTable` (`editor-app.js:1947-1948`) sortiert das von `visibleLog()` gelieferte
  Array vor dem Rendern: `const log = sortByTimestamp(visibleLog());`. `visibleLog()`
  liefert bereits eine Kopie (via `.filter(...)`), und `sortByTimestamp` gibt ein neues
  Array zurück — `logData.log` wird nicht mutiert. `visibleLog()` selbst bleibt unverändert
  (damit `renderTimeline` unberührt bleibt).

## Edge Cases

- **Leeres Log** → leere Tabelle (unverändert).
- **Ungültiger/fehlender `zeitstempel`** → `new Date(undefined)` ergibt `NaN`; solche
  Einträge sortieren ans Ende/erhalten eine stabile Position (kein Absturz). In der Praxis
  filtert `normalizeLogEntries` Einträge ohne gültigen Zeitstempel bereits beim Laden aus.
- **Personenfilter aktiv** → erst filtern, dann sortieren; Reihenfolge bleibt chronologisch.

## Tests

In `tests/test_editor.html` (vorhandenes Muster mit reinen Funktionen):
- `sortByTimestamp`:
  - verkehrte Reihenfolge im Eingabe-Array → aufsteigend sortiert.
  - Eingabe-Array wird **nicht** mutiert (Original-Reihenfolge bleibt).
  - bei gleichem Zeitstempel **stabil** (relative Reihenfolge zweier gleich gestempelter
    Einträge bleibt erhalten).

Kein DOM-Test für `visibleLog`/`renderTable` (konsistent mit der bestehenden
Editor-Teststrategie: reine Funktionen testen, Rendering manuell).

## Scope / YAGNI (bewusst NICHT in v1)

- Kein Sortier-Umschalter, keine „neueste zuerst"-Option.
- Keine Mehrspalten-Sortierung (Person/Typ/Aktion).
- Keine Änderung der gespeicherten Reihenfolge in `logData.log` oder beim Speichern.
