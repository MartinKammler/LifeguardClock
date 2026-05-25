# Release Notes – LifeguardClock v1.3.5

## Tombstones — Editor-Löschungen bleiben jetzt sticky

---

## Überblick

Folge-Release zu v1.3.3 (3-way merge in `saveToCloud`). Damit ist die
zweite Hälfte der „Auto-Stops verschwinden wieder"-Problematik gelöst:

Bisher löschte der Editor Einträge physisch aus dem PIF. Das Tablet hatte
sie weiterhin lokal und pushte sie beim nächsten Stempel wieder hoch —
Endlosschleife. v1.3.5 markiert gelöschte Einträge stattdessen mit
`deleted: true` (Tombstone). Die Markierung bleibt im PIF, das Tablet
übernimmt sie beim nächsten Pull, und die Re-Push-Schleife ist beendet.

---

## Datenformat (rückwärtskompatibel)

```json
{
  "id": 1779543772022.4177,
  "nutzer": "Melanie Stahr",
  "typ": "sanitaetsdienst",
  "aktion": "stop",
  "zeitstempel": "2026-05-23T13:42:44.598Z",
  "auto": true,
  "dauer_ms": 21600000,
  "deleted": true,
  "deletedAt": "2026-05-25T11:23:45.000Z"
}
```

Alte PIFs ohne `deleted`-Feld bleiben unverändert nutzbar — `!entry.deleted`
ist für `undefined` gleich `true`, alle Einträge gelten als live.

---

## Was geändert wurde

**Editor (`editor-app.js`)**:
- `deleteEntry`, `applyDoubleStartFix`, `applyDeleteFix` setzen `deleted: true`
  statt zu filtern.
- `removeShortPairs` und `removeOrphanStops` (Cleanup-Aktionen) erzeugen
  Tombstones statt physischer Löschungen.
- Display-, Validation- und Pair-Detection-Pfade (`visibleLog`,
  `renderPersonFilter`, `populateTypSelect`, `buildValidationIssues`,
  `analyzeAnwesenheitCoverage`, `findPairedStart`, `findNextPairedStop`,
  `_anwesenheitNeeded`, `addSingle`, `saveEdit`) überspringen Tombstones.

**Tablet (`lifeguardclock.js`)**:
- Aktivitäts-/Dauer-Berechnungen (`findLogKeyForOpenStart`, `calcDuration`,
  `calcDurationMs`, `getTypeStartMs`, `rebuildStateFromLog`) ignorieren
  Tombstones — gelöschte Starts gelten als nicht aktiv.
- Hour-Aggregation (`computeHours`, `computeHoursFromPIFs`) zählt
  Tombstones nicht mehr.
- `renderAdmin` und CSV-Export blenden Tombstones aus.
- Admin-Edit-Modal setzt Tombstones beim Speichern statt zu entfernen.
- `pushUserPif` Auto-Stop-Suppression respektiert Tombstones: ein
  gelöschter manueller Stop blockiert keinen Auto-Stop mehr.
- **`mergeUserEntries` überträgt Cloud-Tombstones auf lokale Einträge**:
  Wenn der Editor woanders einen Eintrag tombstoned hat, übernimmt das
  Tablet das beim nächsten Pull.

**Admin-Import (`admin-app.js`)**:
- Auto-Stop-Suppression beim PIF-Import respektiert Tombstones (analog
  Tablet).

**Service Worker:** `CACHE_NAME → lgc-shell-v41`.
**`APP_VERSION → 1.3.5`**.

---

## Vorgesehenes Verhalten

- Editor-Lösch-Button → Eintrag wird tombstoned, verschwindet aus der
  Tabelle, bleibt im PIF mit `deleted: true`.
- Tablet pushed nicht mehr re — ID ist in Cloud schon vorhanden.
- Tablet pulled → lokaler Eintrag wird auch tombstoned (UI-Konsistenz).
- Stundenzähler ignorieren Tombstones → Stunden bleiben korrekt.
- Auto-Stop kann auch dann gepusht werden, wenn der Editor einen früheren
  manuellen Stop gelöscht hat.

---

## Datenmigration

**Keine.** Datenformat ist additiv. Bestehende PIFs ohne `deleted`-Felder
verhalten sich unverändert.

---

## Bekannte Einschränkung

- PIFs wachsen mit der Zeit um Tombstones an. Bei einer Person mit vielen
  Korrekturen können das pro Monat einige KB zusätzlich sein. Eine
  separate „älter als X Monate physisch aufräumen"-Funktion ist nicht
  Teil dieses Release und kann später als Wartungsskript ergänzt werden.
- Die anderen Save-Pfade (`savePifHrefs` in der Validierung,
  `_saveEntriesToCloudPif`, `runMonthCleanupCloud`) haben weiterhin kein
  3-way-Merge — Tombstones überleben dort aber, weil sie als normale
  Entry-Felder mitgeschrieben werden.
