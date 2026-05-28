# Release Notes – LifeguardClock v1.4.0

## Stabilität an Monatsgrenzen, Multi-Device-Robustheit, dynamische Labels

---

Minor-Release. Bündelt Stabilitäts- und Konsistenz-Verbesserungen aus
mehreren Code-Review-Befunden. Kein neues Feature für Endnutzer — alles
unter der Haube, aber wichtig für korrekte Auswertung bei längerem
Betrieb und gelegentlichem Smartphone-Einsatz.

## Was neu ist

### 1) PIF-Push verliert keine Tageswechsel-Auto-Stops mehr

**Bug:** Beim Push der monatlichen PIF wurde mit
`e.zeitstempel?.startsWith(month)` gefiltert. Tageswechsel-Auto-Stops
am 1. eines Monats (z. B. `2026-06-01T03:59:59.999Z`, logisch noch
Vormonat) wurden vom Kalender-Prefix-Filter aussortiert und nie in die
Cloud geschrieben — der Stop existierte nur im lokalen Tablet-Log.

**Fix:** Filter nach logischem Monat:
```js
.filter(e => logicalMonthFromIso(e.zeitstempel) === month)
```

Neue Helper `logicalDayFromIso` und `logicalMonthFromIso` sind
dayBoundaryHour-aware und an einer zentralen Stelle definiert.

### 2) handleAction reconciled jetzt ALLE Typen aus dem Log

**Bug:** `handleAction` reconciled bisher nur den gedrückten Typ aus
dem Log. Die Mutex- und AutoStartKeys-Logik weiter unten prüfte
weiterhin den lokalen `state`-Cache. Im Multi-Device-Setup (Smartphone
als Backup) konnte das zu parallelen offenen Sessions führen, wenn
das Smartphone den PIF schon gepullt aber state noch nicht
aktualisiert hatte.

**Fix:** `rebuildStateFromLog(currentUser.id)` ganz oben in
`handleAction`. Reconciled alle TYPES aus dem lokalen Log, bevor
irgendwelche Checks laufen. Mutex/AutoStart treffen damit immer
Entscheidungen auf konsistenter Basis.

`rebuildStateFromLog` ist optimiert: speichert nur bei tatsächlicher
Änderung, kein unnötiger Cloud-Sync-Trigger.

### 3) Editor-Auto-Stop-Korrektur über Monatsgrenze hinweg

Wenn im Editor ein Auto-Stop angepasst wird und die neue Stop-Zeit
einen anderen logischen Monat trifft (z. B. Tageswechsel-Auto-Stop in
Mai-PIF wird auf 14:00 am 1. Juni korrigiert → logisch Juni), wird
der Eintrag jetzt korrekt **verschoben**:

1. Neuer Eintrag (neue ID, `movedFromId` als Audit-Trail) in Ziel-PIF
   via `_saveEntriesToCloudPif` (3-way-merged).
2. Original-Eintrag in Quell-PIF als Tombstone markieren
   (`deleted: true, deletedAt, movedToMonth`).

Reihenfolge **Insert-then-Tombstone**: schlägt der Insert in die
Ziel-PIF fehl, bleibt der Original-Eintrag unverändert — kein
Datenverlust.

### 4) Dynamische Auto-Reason-Labels

`autoReasonLabel('dayBoundary')` zeigte hardcoded
„Tageswechsel (04:00)". Jetzt baut das Label die Stunde aus
`CONFIG.dayBoundaryHour`:

```js
function autoReasonLabel(reason) {
  if (reason === 'dayBoundary') {
    const h = CONFIG?.dayBoundaryHour ?? 4;
    return `Tageswechsel (${String(h).padStart(2,'0')}:00)`;
  }
  ...
}
```

In `lifeguardclock.js` und `editor-app.js` gleich behandelt.

### 5) Konsolidierer-Cutoff aus Config

Im Admin-Konsolidierer war der Cutoff hardcoded:
```js
if (logDay < '2026-05-08') continue;
```

Risiko: legitime Altdaten bei Saison-Wechsel oder Reimport wurden
still ignoriert. Cutoff stammt jetzt aus `CONFIG.logStartDate`. Ist
die Variable nicht gesetzt, gilt kein Cutoff.

---

## Tests

- **4 neue Integrationstests** für `handleAction` direkt (statt
  rekonstruierter Hilfslogik): Auto-Stop blockt manuellen Stop;
  Mutex erkennt Log-State; AutoStart erkennt Log-State;
  Tageswechsel-Stop landet logisch im Vormonats-PIF.
- **6 Tests** für `logicalMonthFromIso` inkl. PIF-Push-Filter-
  Regressionstest gegen den alten `startsWith`-Bug.
- **Dashboard-Tests Suite 5/6** auf paired start/stop umgestellt
  (waren seit `ac2f7a5` kaputt, wurden vergessen umzustellen).
- **Alter Tageswechsel-Test** auf v1.3.17-Verhalten angepasst
  (Stop bei `03:59:59.999`, nicht `04:00:00`).

---

## Service Worker

- `CACHE_NAME`: `lgc-shell-v1.4.0` (automatisch aus `APP_VERSION` abgeleitet)

## Migration / Update-Hinweise

Keine. Alle Änderungen sind rückwärtskompatibel:

- Optionale Felder (`movedFromId`, `movedToMonth`, `confirmed`,
  `autoReason`) sind nie Pflicht.
- Bestehende PIFs/Logs werden unverändert weiterverwendet.
- Auto-Stops, die vor v1.4 an Monatsgrenzen verloren gingen, werden
  dadurch nicht rückwirkend wiederhergestellt — aber neue
  Tageswechsel landen jetzt korrekt im richtigen PIF.

## Was nicht in v1.4 ist

Aus dem ursprünglich für v1.4 geplanten `hotfix_130`-Branch (ETag-
Concurrency, optimistisches Locking) wurde nichts übernommen. Das
Setup verzichtet bewusst weiter auf ETag/Server-Locking; die
Multi-Device-Konsistenz beruht jetzt auf state-Log-Reconciliation und
Tombstone-Merge — robust für 1 Haupt-Tablet + gelegentliches
Smartphone-Backup.
