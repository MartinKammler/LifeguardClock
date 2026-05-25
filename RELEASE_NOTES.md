# Release Notes – LifeguardClock v1.3.6

## Restliche Save-Pfade gehärtet: 3-way merge + Cleanup-Fix

---

## Überblick

Folge zu v1.3.5 (Tombstones). Behebt einen Folge-Bug in der Cleanup-
Statistik und zieht 3-way merge auch durch die anderen Save-Pfade —
`savePifHrefs` (Validierung) und `runMonthCleanupCloud` (Monatsbereinigung).

---

## Was geändert wurde

**`editor-app.js – savePifHrefs()`**

Bisher blinder PUT pro PIF. Jetzt:
1. Beim `fetchAndValidate` wird zusätzlich ein `validationPifSnapshot`
   gespeichert (Kopie der Cloud-Einträge beim Load).
2. Beim Save: pro href ein `GET fresh` → `mergeWithFreshCloud(fresh,
   cache, snapshot)` → PUT.
3. Tablet-Pushes, die seit „☁ Alle prüfen" passiert sind, bleiben im PIF
   erhalten — Editor-Korrekturen werden trotzdem angewendet.

**`editor-app.js – runMonthCleanupCloud()`**

Bisher blinde Bulk-PUTs nach Analyse. Jetzt:
1. Beim Bulk-Load wird `snapshotMap[href]` mit der frischen Cloud-Version
   befüllt.
2. Vor jedem PUT eines modifizierten PIFs wird ein frisches `GET` gemacht
   und mit `mergeWithFreshCloud` auf den modifizierten Stand gemerged.
3. Das Bulk-Cleanup-Window kann je nach Datenmenge mehrere Sekunden
   dauern — alle Tablet-Pushes in der Zwischenzeit überleben.

**`editor-app.js – Cleanup-Statistik-Fix**

v1.3.5 hat `removeShortPairs` und `removeOrphanStops` auf Tombstones
umgestellt — die Array-Länge bleibt dadurch gleich (`orig.length ===
cleaned.length`). Die Cleanup-Funktionen prüften aber genau diese
Längengleichheit und meldeten daher fälschlich „Alle Einträge sind im
richtigen Monats-File ✓", obwohl Kurzpaare gefunden wurden.

Neue Helper-Funktion `newlyTombstoned(orig, cleaned)` vergleicht die
`deleted`-Flags vor/nach Cleanup und gibt die frisch markierten Einträge
zurück. Confirm-Text angepasst auf „als gelöscht markiert (Tombstone, im
PIF erhalten)".

**`editor-app.js – _saveEntriesToCloudPif()`**

Bisher: Einträge wurden ungeprüft an die Cloud-PIF angehängt. Bei Retry
oder Double-Click konnten Duplikate entstehen.

Jetzt: ID-Dedup vor dem Append — Einträge mit IDs, die schon in der Cloud
stehen, werden übersprungen.

**Service Worker:** `CACHE_NAME → lgc-shell-v42`.
**`APP_VERSION → 1.3.6`**.

---

## Datenmigration

**Keine.** Reine Save-Pfad-Härtung. Bestehende PIFs bleiben unverändert.

---

## Was die v1.3.x-Serie jetzt komplett abdeckt

| Save-Pfad | Verhalten ab v1.3.6 |
|---|---|
| `saveToCloud` (Editor-Tabelle) | 3-way merge (seit v1.3.3) |
| `savePifHrefs` (Validierung) | 3-way merge (neu in v1.3.6) |
| `runMonthCleanupCloud` (Bulk-Cleanup) | 3-way merge pro PIF (neu in v1.3.6) |
| `_saveEntriesToCloudPif` (Mehrpersonen-Modal) | Read-Modify-Write + ID-Dedup (neu in v1.3.6) |
| Editor-Löschungen | Tombstones (seit v1.3.5) |
| Tablet → Cloud Tombstone-Sync | Cloud-Tombstones übernommen (seit v1.3.5) |
| Auto-Stop-Suppression | ignoriert Tombstones (seit v1.3.5) |

---

## Restrisiken

- Zwischen `GET fresh` und `PUT` bleibt ein Mini-Race-Window (ohne
  ETag-Concurrency). Passiert dort ein weiterer Tablet-Push, wird er
  überschrieben. ETag würde das letzte Prozent decken — bleibt für v1.4.
- PIFs wachsen mit Tombstones langsam an (siehe v1.3.5).
