# Design: Plausibilitäts-Gate + Dauer-Neuberechnung beim Speichern (Editor)

**Datum:** 2026-05-30
**Status:** Freigegeben (Design), Implementierungsplan folgt

## Problem

Im Editor ist `dauer_ms` (die Dauer eines Stop-Eintrags) ein **gespeicherter Snapshot**,
der nur dann neu berechnet wird, wenn man die Zeit des Stops oder seines Starts direkt im
Edit-Dialog ändert (`saveEdit`). **Nicht** neu berechnet wird er beim Umbauen eines Tages:

- Nachbar-Eintrag **löschen** (`deleteEntry` setzt nur Tombstone) → Partner behält alte Dauer.
- Nachbar-Eintrag **hinzufügen** (`addSingle`/`addPair`) → bestehende Stops bleiben unverändert.
- **Einzel-Stop/Auto-Stop** → Dauer wird einmalig gegen den *damals* jüngsten/offenen Start
  gerechnet; ist der richtige Start nicht präsent, bindet sie sich an einen früheren
  (notfalls von einem anderen Tag).

Folge: gespeicherte Dauern können im Widerspruch zu ihren eigenen Zeitstempeln stehen
(real beobachtet: ein 08:00→11:30-Paar mit gespeicherten 22:35 h; Melanies 24.05. mit
6,00 h für eine 1:48-Session). Dashboard/Editor zeigen den falschen gespeicherten Wert.

## Ziel

Beim **Speichern** im Editor:

1. **Dauern aus dem aktuellen Struktur-Stand neu ableiten**, sodass `dauer_ms` nie mehr
   im Widerspruch zu den Zeitstempeln steht.
2. **Strikt blockieren**, solange die Struktur nicht plausibel ist (offene Starts,
   Orphan-Stops, Doppel-Starts) — passend zum Workflow „abends editieren, wenn alle
   Stempelzeiten erledigt sind".

## Kernprinzip: `dauer_ms` wird ein abgeleitetes Feld

`dauer_ms` eines Stops = `Stop-Zeitstempel − Start-Zeitstempel des zugehörigen Paares`.
Das Pairing ist **sequentiell pro `nutzer|typ`**, zeitlich sortiert, ein offener Start
zur Zeit (identisch zur bereits existierenden Logik in `validatePairs` und
`buildValidationIssues`): erster Start ↔ erster Stop, zweiter ↔ zweiter usw.

- Gilt für **alle** Stops, auch Auto-Stops. `auto`, `autoReason`, `confirmed`, `editedAt`
  bleiben erhalten — nur `dauer_ms` wird auf den abgeleiteten Wert gesetzt.
- Gelöschte Einträge (`deleted`) werden beim Pairing ignoriert.
- Da zeitlich sortiert gepaart wird, ist `Start ≤ Stop` immer erfüllt → keine negativen
  oder überlappenden Dauern möglich.

## Strikte Blockade beim Speichern

Vor dem Schreiben läuft die Pairing-Prüfung über den sichtbaren (nicht gelöschten) Stand.
**Speichern wird abgebrochen (kein PUT)**, solange es **strukturelle Fehler** gibt:

| Fehler | Bedeutung |
|---|---|
| offener Start | Start ohne zugehörigen Stop |
| Orphan-Stop | Stop ohne vorausgehenden offenen Start |
| Doppel-Start | zweiter Start, bevor der erste gestoppt wurde |

Bei Blockade: klare Meldung (Anzahl + Sprung in den bestehenden **Validierungs-Tab**),
**kein** Speichern. Erst wenn die Prüfung sauber ist → Neuberechnung der Dauern → der
bestehende Speicher-Ablauf (3-Way-Merge + PUT).

### Blockierend ≠ nur Hinweis

- **Blockierend (strukturell):** offener Start, Orphan-Stop, Doppel-Start.
- **Nicht blockierend (Hinweis):** „verdächtig kurze Dauer" (< `MIN_PAIR_DURATION_MS`,
  15 min) und „Auto-Stop prüfen" (`auto-stop-review`). Das sind Review-Hinweise, keine
  Defekte — sonst ließen sich legitime kurze Dienste nicht speichern. Diese erscheinen
  weiterhin im Validierungs-Tab, verhindern das Speichern aber nicht.

## Architektur / Komponenten

Eine neue **reine Funktion** in `editor-app.js`:

```
recomputeDurations(log) → neues log-Array
```

- Gruppiert nach `nutzer|typ`, ignoriert `deleted`, sortiert nach Zeit, paart sequentiell.
- Setzt auf jedem gepaarten Stop `dauer_ms = stopTs − startTs`.
- Stops ohne gültigen Start (dürfen im sauberen Zustand nicht vorkommen) bleiben
  unverändert — die Save-Gate verhindert ohnehin, dass es dazu kommt.
- Rein, ohne Seiteneffekte → unabhängig testbar.

Eine Prüf-Funktion für die Gate — die bestehende `validatePairs(log)` liefert bereits die
Menge der strukturell betroffenen Einträge (offen/orphan/doppelt). Die Gate nutzt
**`validatePairs`** (kein neuer Detektor nötig).

### Andockpunkt

`saveToCloud()` (Button „☁ Speichern"), zu Beginn:

1. `const issues = validatePairs(logData.log);`
2. `if (issues.size) { → Toast/Hinweis, activeTab = 'validation', renderAll(), return; }`
3. `logData.log = recomputeDurations(logData.log);`
4. unveränderter Rest: 3-Way-Merge (`mergeWithFreshCloud`) + PUT.

Gilt für PIF- **und** lokale Logs (beide laufen durch `saveToCloud`). Der bestehende
Merge bleibt unangetastet; die Neuberechnung passiert auf `logData.log` davor.

## Datenfluss

Editor-Änderungen (add/delete/edit) → „☁ Speichern" → `validatePairs` →
(Issues? → Abbruch + Validierungs-Tab) → `recomputeDurations` → `mergeWithFreshCloud` →
PUT. Dashboard/andere Geräte lesen anschließend konsistente Dauern.

## Edge Cases

- **Mehrere Sessions pro Tag/Typ:** sequentielles Pairing ordnet korrekt zu.
- **Tageswechsel-Auto-Stop:** Start (z. B. 23:00) und 04:00-Auto-Stop gehören logisch zum
  selben Tag/Monat → liegen in derselben PIF → paaren normal, kein Sonderfall.
- **Monatsübergreifende Sessions:** existieren im System nicht (Tageswechsel-Auto-Stop
  schließt die Session am dayBoundary). Träte doch ein Orphan-Stop auf, blockiert die
  Gate korrekt als echter Fehler.
- **Altlasten** (z. B. Melanies 24.05.): werden automatisch korrigiert, sobald die Datei
  das nächste Mal im Editor gespeichert wird. Kein separater Migrationsschritt.

## Nicht-Ziele (YAGNI)

- Keine automatische Reparatur/„Auto-Fix" beim Speichern (bewusst: Blockade statt stiller
  Änderung; Reparatur läuft über den bestehenden Validierungs-Tab).
- Keine Änderung am 3-Way-Merge oder an der Pairing-Definition.
- Keine Neuberechnung in der Haupt-App (`lifeguardclock.js`) — dort entstehen Dauern live
  beim Stempeln; dieses Feature betrifft den Editor-Korrekturpfad.
- Keine Blockade auf Kurzpaar/Auto-Stop-Review (nur Hinweise).

## Betroffene Dateien

| Datei | Änderung |
|---|---|
| `editor-app.js` | neue `recomputeDurations(log)`; Gate + Aufruf in `saveToCloud()` |
| `tests/test_editor.html` | Tests für `recomputeDurations` und die Save-Gate |
| `version.js` u. Release-Dateien | Versionsbump beim Release |

## Tests

`tests/test_editor.html`, neue Suite:

- **recomputeDurations:**
  - einfaches Paar → Dauer = Stop − Start
  - mehrere Sessions/Tag → jede Dauer korrekt sequentiell
  - Auto-Stop → Dauer neu berechnet, `auto`/`autoReason` bleiben
  - gelöschter Nachbar-Start wird ignoriert → Dauer gegen den gültigen Start
  - Stop ohne Start → `dauer_ms` unverändert (kein Crash)
- **Save-Gate (über `validatePairs`):**
  - offener Start / Orphan-Stop / Doppel-Start → `issues.size > 0` (blockiert)
  - sauberer Stand → `issues.size === 0` (speichert)
  - Kurzpaar (< 15 min) und Auto-Stop-Review erzeugen **keine** `validatePairs`-Blockade

`npm test` muss grün sein (headless Runner, seit v1.4.1).

## Erfolgskriterium

Nach einem Editor-Speichern entspricht jede `dauer_ms` exakt `Stop − Start` ihres
sequentiellen Paares; ein Speichern mit offenem Start / Orphan-Stop / Doppel-Start ist
nicht möglich (Hinweis + Validierungs-Tab). Bestehende falsche Dauern werden beim
nächsten Speichern der jeweiligen Datei automatisch korrigiert.

## Rest-Risiken

- Eine zuvor *bewusst* manuell gesetzte, von `Stop − Start` abweichende Dauer würde beim
  Speichern überschrieben. Das ist beabsichtigt — `dauer_ms` soll ein abgeleiteter Wert
  sein, der nie den Zeitstempeln widerspricht.
- Greift nur beim Speichern **im Editor**. Auto-Stops, die in der Haupt-App mit falschem
  offenen Start entstehen, werden erst beim nächsten Editor-Speichern der Datei korrigiert
  (akzeptiert; die Haupt-App ist nicht Teil dieses Vorhabens).
