# Release Notes – LifeguardClock v1.3.0

## Rollback auf v1.2.5-Stand

---

## Überblick

Die Releases v1.2.6–v1.2.10 haben mehrere Neuerungen eingeführt (ETag-basierte
Concurrency, updatedAt-Merge-Logik, logische Tagesgrenze, FileLocked-Retry), die
sich im laufenden Betrieb als instabil erwiesen. Gleichzeitig sind WebDAV-Schreibvorgänge
auf dem Server durch PHP-FPM-Worker-Starvation ausgefallen, was den Tablet-Sync
blockiert hat.

v1.3.0 setzt die App-Logik auf den bewährten Stand von v1.2.5 zurück. Der Service
Worker wird mit einem frischen Cache-Namen ausgerollt, sodass alle Geräte den
neuen Stand laden.

Die Features aus v1.2.6–v1.2.10 werden über das Wochenende in einem separaten
Branch überarbeitet und danach als v1.4 ausgerollt.

---

## Was zurückgesetzt wurde

- `editor-app.js`: ETag-Concurrency-Helfer (`pifPutWithMerge`, `davPutJsonWithEtag`),
  updatedAt-Unterstützung, FileLocked-Retry-Logik entfernt
- `lifeguardclock.js`: `logicalDayFromIso`, `logicalMonthFromIso`, admin-PW-Lock-Persistenz
  in localStorage, `mergeUserEntries`-updatedAt-Logik entfernt
- Tests: `test_editor.html`, `test_LifeguardClock.html` auf v1.2.5-Stand

---

## Datenmigration

**Keine.** Bestehende Daten bleiben unverändert. Der Rollback betrifft ausschließlich
App-Logik, nicht das Datenformat.

---

## Service Worker

- `CACHE_NAME` auf `lgc-shell-v36` erhöht (erzwingt Cache-Neuaufbau auf allen Geräten).

## Version

- `APP_VERSION = '1.3.0'`
