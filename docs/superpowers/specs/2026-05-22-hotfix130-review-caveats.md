# Review-Caveats: hotfix_130 (v1.4-Kandidat)

**Stand:** 2026-05-22  
**Branch:** `hotfix_130` (lokal, unstaged, noch nicht committed)  
**Ziel:** v1.4 — ETag-Concurrency, Merge-Semantik, UTC-Monatsbug-Fix

---

## Was der Branch macht

1. **UTC-Monatsbug-Fix** (`monthFromIsoLocal` / `monthFromIso`)  
   Stempel um 00:30 CEST (= 22:30 UTC) landeten bisher im falschen Monats-PIF, weil `String(iso).slice(0,7)` den UTC-Monat liefert. Gefixt auf `new Date()` → lokaler Kalendermonat. Tests 18-8, 19-6 decken das ab. ✅

2. **ETag-Concurrency** in allen drei Write-Pfaden  
   - `lifeguardclock.js` → `pushUserPif`  
   - `editor-app.js` → `saveToCloud`, `savePifHrefs`, `_saveEntriesToCloudPif`  
   - `admin-app.js` → PIF-Import  
   Muster: GET mit ETag → merge-Callback → PUT mit `If-Match`. Retry auf 409 / 412 / 423, max. 3 Versuche. ✅

3. **Merge-Semantik im Editor** (`mergeEditedPifEntries`)  
   Eigene Bearbeitungen gewinnen; Cloud-Neuzugänge die während des Editierens entstanden bleiben erhalten; Originale werden nicht gedoppelt. Test Suite 19b deckt das ab. ✅

4. **Deduplication** in `_saveEntriesToCloudPif` und Admin-Import  
   `existingIds`-Check vor Push verhindert Duplikate bei Retry-Läufen. ✅

---

## Caveats / offene Risiken

### ⚠ 1. GET vor PUT = extra shared lock pro Speichervorgang

Das ETag-Muster schickt **zwei** Requests (GET + PUT) statt einem.  
Jeder GET auf Nextcloud erzeugt einen **shared lock** in `oc_file_locks`.

Mit **DB-Advisory-Locking** (Nextcloud-Default ohne Redis): Locks haben kein TTL → sammeln sich bei parallelen Sync-Clients → 423-Kaskade (war das Kernproblem von v1.2.6–v1.2.9).

Mit **Redis-Locking** (aktuell konfiguriert): Locks laufen automatisch ab → das Muster ist tragfähig.

**Voraussetzung für v1.4:** Redis-Locking muss stabil bleiben.  
Risiko: Nextcloud-Update überschreibt `memcache.locking` stillschweigend → sofort im alten Problem.

**Empfehlung:** Nach dem Wochenende-Test `config.php` auf `memcache.locking => \OC\Memcache\Redis` prüfen, bevor gemergt wird.

---

### ⚠ 2. Retry-Delay sehr kurz

Aktuelle Delays: 250 ms / 500 ms / 750 ms (gesamt ~1,5 s).  
v1.2.10 verwendete 1 500 ms **pro Versuch**.

Bei einem Nextcloud-Desktop-Client der eine Datei für mehrere Sekunden hält, können 3 × 250 ms alle fehlschlagen.  
Background sync (alle 5 min) schickt 15+ parallele GET+PUT-Sequenzen → im Worst Case alle innerhalb desselben Lock-Fensters.

**Empfehlung:** Delay auf 500 ms / 1 000 ms / 1 500 ms erhöhen, oder separater Pfad für 423 (länger warten) vs. 412 (kurz reichen reicht).

---

### ℹ 3. Redundanter `.ok`-Check in `savePifHrefs`

```js
.then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); })
```

`pifPutJsonWithMerge` wirft bereits vor einem non-OK-Return — dieser Check ist toter Code.  
Kein Funktionsfehler, kann beim Aufräumen entfernt werden.

---

### ℹ 4. Code-Duplikation über 3 Dateien

`sleep`, `davFetchJsonWithEtag`, `davPutJsonWithEtag`, `pifPutWithMerge` existieren je eigenständig in  
`lifeguardclock.js`, `editor-app.js`, `admin-app.js`.  
Unvermeidbar ohne Build-Step. Bei zukünftigen Änderungen alle drei Stellen synchron halten.

---

## Testplan für das Wochenende

- [ ] WebDAV-PUT unter Last: background sync aktiv, gleichzeitig Editor speichert → kein 423-Hänger
- [ ] Tablet-Sync während Editor geöffnet → Merge-Semantik bewahrt Cloud-Neuzugänge
- [ ] Stempel um 00:30 CEST → landet im richtigen Monats-PIF (UTC-Bug-Regressionstest)
- [ ] `config.php` auf Redis-Locking prüfen (`memcache.locking`)
- [ ] PHP-FPM-Worker-Count vor/nach Sync-Lauf beobachten (kein starvation)

---

## Entscheidung

Branch committen und als v1.4 mergen **erst nach** erfolgreichem Wochenende-Test.
