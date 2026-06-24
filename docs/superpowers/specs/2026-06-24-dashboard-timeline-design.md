# Design: Dashboard-Timeline (Tages-Gantt für alle Personen)

**Datum:** 2026-06-24
**Status:** Entwurf, vom Nutzer freigegeben (Brainstorming)
**Betroffene Dateien:** `dashboard-app.js`, `dashboard.html`, `tests/test_dashboard.html`

## Ziel

Das Dashboard um einen neuen Tab **„Timeline"** erweitern, der für **einen Tag** alle
Personen gleichzeitig als **Gantt-Balken auf einer Tageszeit-Achse** zeigt: Wer war wann
da und hat welche Tätigkeit gemacht. Ergänzt die bestehenden Tabs (Übersicht · Tage ·
Wochen · Personen · Export), die nur **aggregierte Stundensummen** zeigen
(`DB.by[tag][person][typ] = ms`), um eine **zeitliche** Sicht.

Vorlage ist die bereits vorhandene Editor-Timeline (`editor-app.js` `renderTimeline`,
`tl-seg`-Balken via `left%`/`width%`), jedoch für **alle Personen eines Tages** statt für
ein geladenes Log.

## UX / Verhalten

- **Neuer Tab „Timeline"** in der Dashboard-Navigation.
- Zeigt genau **einen Tag** mit **Vor/Zurück-Navigation** und Kopfzeile
  (z. B. „‹ · Di 24.06.2026 · ›"). Eigener Tag-Index (`tlDayIdx`), unabhängig vom
  „Tage"-Tab; initial der letzte Tag mit Daten.
- **Eine Zeile pro Person**, sortiert nach **erster Aktivität** des Tages (früheste oben →
  treppenartige Anordnung). Nur Personen mit mindestens einem Intervall an dem Tag.
- Pro Zeile auf einer gemeinsamen Spur:
  - **Anwesenheit** als **blasser Hintergrund-Balken** über die Präsenzzeit,
  - **Tätigkeiten** (Wachdienst, Sanitätsdienst, Helfer, Ausbildung, Verwaltung) als
    **kräftige farbige Segmente** darauf. Farben aus `T_INFO`/`tStyle` (bestehende
    Typfarben des Dashboards).
- **Stunden-Achse** oben: von erster bis letzter Aktivität des Tages, auf **volle Stunde**
  auf-/abgerundet, **gemeinsam für alle Personen**. Stündliche Ticks mit Uhrzeit-Labels.
- **Legende** der an diesem Tag tatsächlich genutzten Typen.
- **Tooltip** je Segment (natives `title`-Attribut):
  „Person · Tätigkeit · 09:00–12:00 · 3:00 h".
- **Leerer Tag / keine Daten** → freundlicher Hinweis (analog zu vorhandenen
  Leer-Zuständen).

## Datenmodell

Die Timeline braucht echte **Start/Stop-Intervalle**, nicht nur Dauersummen. Diese fallen
in der bestehenden Paarungs-Schleife in `buildDB` (`dashboard-app.js:324‑366`) ohnehin an
und werden dort zusätzlich gesammelt.

- Neue Struktur am DB-Objekt:
  ```
  DB.intervals[day] = [ { person, typ, start: <ms>, end: <ms>, open: <bool> }, … ]
  ```
- Befüllung in der vorhandenen Schleife:
  - Bei jedem vollständigen Start→Stop-Paar ein Intervall mit
    `start = Date(openStart).getTime()`, `end = Date(stop).getTime()`, `open = false`.
    Das `end` wird aus dem **Stop-Zeitstempel** abgeleitet (nicht aus `dauer_ms`), damit die
    Balkenlage der echten Uhrzeit entspricht. (Die ms-Summe in `by` bleibt unverändert
    `dauer_ms`-basiert.)
  - Bei **offenem Start ohne Stop** am Gruppenende: Intervall mit `open = true`,
    `end = null` (beim Rendern auf das Achsen-Ende geklemmt).
- `DB.intervals` wird wie `by`, `days`, `persons` aus `buildDB` zurückgegeben.

### Reine, testbare Hilfsfunktionen

- `timelineAxis(intervals)` → `{ minMs, maxMs }`
  - `minMs` = kleinster `start`, auf volle Stunde **abgerundet**.
  - `maxMs` = größtes `end` (für offene Intervalle der größte `start`), auf volle Stunde
    **aufgerundet**.
  - Leere Eingabe → `null` (Render zeigt Leer-Hinweis).
- `sortPersonsByFirstActivity(intervals)` → `string[]`
  - Personen nach kleinstem `start` aufsteigend; Tie-Break alphabetisch.

Beide Funktionen sind frei von DOM/Globals und werden in `tests/test_dashboard.html`
unit-getestet.

## Rendering

- Neue Funktion `renderTimeline()` in `dashboard-app.js`, strukturell analog zur
  Editor-Timeline:
  1. Intervalle des aktuellen Tags (`DB.intervals[day]`) holen.
  2. Achse via `timelineAxis(...)`; bei `null` Leer-Hinweis rendern und return.
  3. Personenreihenfolge via `sortPersonsByFirstActivity(...)`.
  4. Pro Person eine Zeile (`dtl-row`) mit einer Spur (`dtl-track`):
     - Anwesenheits-Intervalle (identifiziert über `typ === 'anwesenheit'`) als
       `dtl-seg dtl-seg-anwesenheit` (blass, im Hintergrund/voller Spurhöhe),
     - übrige Typen als `dtl-seg` in Typfarbe (darüber, geringere Höhe),
     - offene Intervalle als `dtl-seg dtl-seg-open` (gestrichelt),
     - Position: `left = (start-minMs)/range*100`, `width = (end-start)/range*100`.
  5. Achsenleiste (`dtl-axis`) mit stündlichen Ticks und Legende (`dtl-legend`).
- **CSS** dashboard-scoped (`dtl-*`) in `dashboard.html` ergänzen, optisch an die
  bestehende Editor-Timeline angelehnt.
- **Tab-Einbindung:**
  - Tab-Button + Panel-Container in `dashboard.html`.
  - Tab-Liste in `dashboard-app.js:387` (`['overview','days','weeks','persons','export']`)
    um `'timeline'` erweitern; `renderTimeline()` im Render-Zyklus aufrufen.
  - Vor/Zurück-Buttons setzen `tlDayIdx` (geklemmt auf `0 … DB.days.length-1`) und rufen
    `renderTimeline()`.

## Edge Cases

- **Tagesübergreifende Auto-Stops** (Start am Vortag, Stop nach 04:00-Tagesgrenze): Das
  Intervall wird – konsistent zur bestehenden Summen-Logik – dem **Tag des Starts**
  zugeordnet und beim Rendern am Achsen-/Tagesfenster **geklemmt**. Bewusste
  Vereinfachung; kein Balken über zwei Tage.
- **Verwaiste Stops** ohne rekonstruierbaren Start: wie bisher ignoriert (kein Intervall).
- **Anwesenheit ohne Tätigkeit**: nur der blasse Hintergrund-Balken erscheint.
- **Offene Starts** (kein Stop, kein `dauer_ms`): als offenes, gestricheltes Segment bis
  Achsen-Ende.
- **Gelöschte Einträge** (`deleted`): wie in `buildDB` bereits, übersprungen.
- **Überlappende solide Tätigkeiten** auf derselben Spur (selten, da `mutexKeys` die
  meisten Konflikte verhindert): werden in v1 überlagert gezeichnet (späteres Segment
  optisch oben). Bewusst akzeptiert; keine Aufspaltung in Unterzeilen.

## Tests

In `tests/test_dashboard.html` (vorhandenes Muster mit reinen Funktionen):
- `timelineAxis`: leere Eingabe → null; Rundung auf volle Stunde (ab/auf); offene
  Intervalle gehen über `start` in `maxMs` ein.
- `sortPersonsByFirstActivity`: Reihenfolge nach frühestem Start; alphabetischer Tie-Break.
- Intervall-Extraktion (sofern als prüfbare Einheit isolierbar): vollständiges Paar →
  ein Intervall mit korrekten `start`/`end`; offener Start → `open:true`; verwaister Stop →
  kein Intervall.

Keine DOM-Render-Tests (konsistent mit bestehender Dashboard-Test-Strategie: reine
Funktionen testen, Rendering manuell).

## Scope / YAGNI (bewusst NICHT in v1)

- Keine **Wochen-Timeline**.
- Kein Zoom/Pan, keine feste 06–22-Achse (dynamisch pro Tag genügt).
- Kein Klick-Drilldown, keine Filter nach Person/Typ.
- Keine Echtzeit-/Live-Aktualisierung.

Erst der Tages-Gantt sauber und testbar; Erweiterungen später als eigene Specs.
