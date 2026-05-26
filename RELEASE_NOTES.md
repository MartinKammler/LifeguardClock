# Release Notes – LifeguardClock v1.3.12

## Nutzer-Tombstones mit Metadaten, Dashboard-Härtung, automatisches Cache-Versioning

---

## Was neu ist

### 1) Nutzer-Tombstones mit Metadaten

Beim Löschen eines Nutzers im Admin wird ein Eintrag in `removedUsers`
geschrieben:

```json
{
  "id": "u…",
  "name": "Max Mustermann",
  "deletedAt": "2026-05-26T…",
  "deletedBy": "admin"
}
```

Parallel bleibt die Legacy-`removedIds`-Liste erhalten (rückwärtskompatibel).
Damit ist nachvollziehbar, wer wann gelöscht wurde — Diagnose von
versehentlichen Löschungen wird möglich.

Tablet (`syncUsersFromCloud`) liest bevorzugt `removedUsers`, fällt auf
`removedIds` zurück.

### 2) Admin-Export enthält Tombstones

Der „Export"-Button im Admin schreibt jetzt `removedIds` und
`removedUsers` mit ins JSON. Vorher hätte das Wiederherstellen eines
Exports gelöschte Nutzer „wiederbelebt".

### 3) Dashboard-Warnung bei Gerätedateien

Beim manuellen Ordner-Import meldet das Dashboard via Toast, wenn
Gerätedateien (`lgc_<device>_<date>.json`) statt PIFs geladen wurden.
Diese sind reine Backups — offizielle Auswertung läuft über PIFs.
Cloud-Load ist bereits PIF-only, daher unverändert.

### 4) SW `CACHE_NAME` aus `APP_VERSION` abgeleitet

`sw.js` macht jetzt `importScripts('./version.js')` und baut
`CACHE_NAME = 'lgc-shell-v' + APP_VERSION`. Damit kann es keine
Drift mehr zwischen App-Version und Cache-Name geben — bei Release
nur noch `version.js` bumpen. Browser detektieren auch
importScripts-Änderungen für SW-Update (Chrome 67+/Firefox 56+).

### 5) `_saveEntriesToCloudPif` 3-way merge

Konsistent zu `saveToCloud` und `savePifHrefs`: statt GET+append+PUT
jetzt `mergeWithFreshCloud` mit leerem Snapshot. Tablet-Pushes
zwischen GET und PUT überleben.

---

## Geändert (Release-Workflow)

Ab v1.3.12 sind beim Release nur noch 3 Dateien zu bumpen:

| Datei | Was |
|---|---|
| `version.js` | `APP_VERSION` |
| `make-release.ps1` | Default-Version-Param |
| `README.md` | Beispiel-Command |

NICHT mehr nötig:
- `sw.js` (CACHE_NAME wird abgeleitet)
- `tests/test_sw.html` (lädt `version.js` und leitet ab)

Skill `lifeguardclock-release` entsprechend ausgedünnt.

---

## Tests

`tests/test_sw.html` lädt jetzt `../version.js`, leitet `CACHE_NAME`
analog zur SW-Logik ab. Zwei neue Tests:
- „CACHE_NAME wird aus APP_VERSION abgeleitet"
- „APP_SHELL enthält version.js"

---

## Datenmigration

**Keine.** Alle Änderungen sind rückwärtskompatibel:
- `removedUsers` ist additiv — alte Clients lesen `removedIds`
- Cache-Name-Änderung führt zu sauberem SW-Update (alter Cache wird
  durch `caches.delete` in `activate`-Handler entsorgt)

---

## Service Worker

- `CACHE_NAME` jetzt `lgc-shell-v1.3.12` (auto-derived).
- `APP_SHELL` enthält `version.js` — wichtig, damit der SW die
  Versionsquelle offline cacht.

---

## Restrisiken

- Wenn `version.js` im SW-Kontext per `importScripts` nicht ladbar ist
  (z.B. wegen Pfad-Fehler), fällt CACHE_NAME auf `lgc-shell-v0` zurück.
  Sollte nicht passieren, da `version.js` Teil des APP_SHELL ist; aber
  als Defense-in-depth markiert.
- Tombstone-Metadaten `deletedBy: 'admin'` ist generisch — falls
  später echte Admin-Identifikation gewünscht ist (z.B. „welcher
  Admin hat gelöscht"), muss das Admin-Login auch eine Identität
  führen.
