# Release Notes – LifeguardClock v1.3.3

## Editor: PIF-Speichern überschreibt keine Tablet-Pushes mehr

---

## Überblick

Hotfix auf v1.3.2. Bisher hat der Editor beim Klick auf „☁ Speichern" die
PIF-Datei in der Cloud komplett mit dem aktuellen Buffer überschrieben —
Auto-Stops und Live-Stempel, die das Tablet zwischen Editor-Load und -Save
gepusht hat, gingen dabei verloren.

Beobachtbares Symptom: Bei Nutzern, deren Daten kurz vor einer Editor-Session
am Tablet noch verändert wurden (z.B. 6h-Auto-Stop), fehlten diese Einträge
nach dem Editor-Save komplett im PIF. Über alle 48 PIFs hinweg lag die
Auto-Stop-Quote bei 0,4 % — bei einer 6h/2h-Hardlimit-App müsste es
deutlich höher sein.

---

## Was geändert wurde

**`editor-app.js – saveToCloud()`** verwendet jetzt 3-way merge:

1. Beim Cloud-Load (`loadFromCloud`) wird ein Snapshot der geladenen
   PIF-Einträge gemerkt (`cloudSnapshot`).
2. Beim Save wird der aktuelle Cloud-Stand frisch geladen.
3. Editor-Diffs gegen den Snapshot werden auf den frischen Cloud-Stand
   appliziert:
   - **Adds** (im Editor neu) → werden hinzugefügt
   - **Edits** (im Editor verändert) → überschreiben die Cloud-Version
   - **Löschungen** (im Editor entfernt) → werden im PUT weggelassen
4. Tablet-Adds, die im frischen Cloud-Stand neu sind (nicht im Snapshot,
   nicht in den Editor-Daten), bleiben **erhalten**.
5. Wurden Tablet-Adds übernommen, wird die Editor-UI aktualisiert (Toast:
   „Gespeichert. N neue Tablet-Einträge übernommen.") und die History
   ergänzt.

**Service Worker:** `CACHE_NAME → lgc-shell-v39`. **`APP_VERSION → 1.3.3`**.

---

## Bekannte Einschränkung

Editor-Löschungen sind weiterhin **nicht sticky**. Wenn der Editor einen
Eintrag löscht, hat das Tablet ihn weiterhin lokal und pushed ihn beim
nächsten Stempelvorgang wieder hoch. Das ist konservatives Verhalten
(„nichts geht verloren"), aber unbequem.

→ Wird mit **v1.3.4** über das Tombstone-Pattern (soft-delete via
`deleted: true`-Flag im Eintrag) gelöst. Dann respektieren Tablet UND Editor
die Löschmarkierung, und die Re-Push-Schleife ist beendet.

---

## Datenmigration

**Keine.** Reine Client-Logik. Alte PIFs werden unverändert geladen, die
3-way-Merge-Logik greift nur für PIF-Dateien (`lgc_pif_*.json`) — alte
Single-Writer-Backups verhalten sich wie bisher.

---

## Restrisiken

- 3-way merge ist robust gegen den häufigsten Race (Tablet pushed Auto-Stop
  während Editor offen ist). Es bleibt aber ein Mini-Fenster zwischen
  „freshCloud GET" und „PUT" — passiert dort ein weiterer Tablet-Push, wird
  dieser von unserem PUT überschrieben. ETag-Concurrency würde das letzte
  Prozent decken (v1.4).
- Andere Save-Pfade (`savePifHrefs` in der Validierung, `_saveEntriesToCloudPif`
  im Mehrpersonen-Modal, `runMonthCleanupCloud`) bleiben unverändert und
  haben weiterhin die alte Blind-Write-Semantik.
