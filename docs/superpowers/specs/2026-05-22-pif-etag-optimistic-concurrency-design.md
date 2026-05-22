# Design: PIF-Schreibvorgänge mit ETag/If-Match konfliktfest machen

**Datum:** 2026-05-22
**Feature:** Optimistic Concurrency für alle PIF-PUTs gegen WebDAV/Nextcloud

---

## Ziel

PIF-Dateien (`lgc_pif_<userId>_<month>.json`) werden heute per klassischem Read-Modify-Write geschrieben — ohne Versionsprüfung. Wenn zwei Geräte zwischen dem Read und dem PUT eines anderen Geräts schreiben, gehen Einträge verloren.

Ziel: Alle PIF-Writes nutzen WebDAV-ETags (`If-Match` bei Update, `If-None-Match: *` bei Create). Bei Konflikt (HTTP 412) wird die Datei neu gelesen, gemerged und der PUT wiederholt — bis zu einem konfigurierbaren Retry-Limit.

---

## Scope

**Im Scope:**
- Standard-Stempel-Sync (`pushUserPif` in `lifeguardclock.js`)
- Editor-Add (`_saveEntriesToCloudPif` in `editor-app.js`)
- Monatsbereinigung (`runMonthCleanupCloud` in `editor-app.js`)

**Nicht im Scope (eigene Releases):**
- `lgc_users.json`, `lgc_types.json`, `lgc_config_<device>.json` — ETag-Schutz hier nicht zwingend (Schreib-Hotspots sind die PIFs)
- Transaktionale Integrität der Monatsbereinigung (Backup-Manifest, Rollback) → v1.4.0
- `updatedAt`-Metadaten für Entry-Korrekturen → v1.4.0

---

## Architektur

Ein zentraler Helper kapselt das Read-Modify-Write-Muster vollständig:

```js
async function pifPutWithMerge(url, mergeFn, cfg, opts = {}) {
  const maxRetries = opts.maxRetries ?? 3;
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    // 1. Read existing + ETag (404 → neue Datei)
    let existing = null;
    let etag = null;
    const r = await fetch(url, { headers: cloudHeaders(cfg), cache: 'no-store' });
    if (r.ok) {
      existing = await r.json();
      etag = r.headers.get('ETag');
    } else if (r.status !== 404) {
      throw new Error(`Read ${url}: HTTP ${r.status}`);
    }

    // 2. Caller baut neuen Inhalt aus altem
    const newContent = await mergeFn(existing);

    // 3. PUT mit If-Match (Update) oder If-None-Match: * (Create)
    const ifHeader = etag ? { 'If-Match': etag } : { 'If-None-Match': '*' };
    const resp = await fetch(url, {
      method: 'PUT',
      headers: { ...cloudHeaders(cfg), ...ifHeader },
      body: JSON.stringify(newContent),
    });

    if (resp.ok) return true;
    if (resp.status === 412) continue;  // ETag-Mismatch → Schleife dreht sich neu
    throw new Error(`PUT ${url}: HTTP ${resp.status}`);
  }
  throw new Error(`PUT ${url}: nach ${maxRetries} Versuchen weiterhin Konflikt`);
}
```

**Schnittstelle:**
- `url` — vollständige WebDAV-URL des PIF
- `mergeFn(existing)` — Funktion, die aus dem aktuellen Cloud-Stand (oder `null` bei neuer Datei) das neue JSON-Objekt baut. Wird bei jedem Retry erneut aufgerufen
- `cfg` — Cloud-Konfig (für `cloudHeaders`)
- `opts.maxRetries` — Default 3

---

## Migration der drei Call-Sites

### a) `pushUserPif()` in `lifeguardclock.js`

Die bestehende Merge-Logik (lokale Einträge + Auto-Stop-Spezialregel) wird in die `mergeFn` verschoben. `maxRetries: 3` (Default).

### b) `_saveEntriesToCloudPif()` in `editor-app.js`

Editor-Adds für fremde PIFs (anderer Nutzer/Monat). `mergeFn` hängt neue Einträge an, dedupliziert via ID. `maxRetries: 3` (Default).

### c) `runMonthCleanupCloud()` in `editor-app.js`

**Sonderfall.** Bei Konflikt soll der Cleanup nicht überschreiben, sondern abbrechen — der gerade parallel geschriebene Stempel des anderen Geräts würde sonst verloren gehen. Daher:

- `maxRetries: 1` → erster 412 wirft sofort
- PUTs laufen **sequentiell** statt `Promise.all` — beim ersten Wurf bricht die Schleife sauber ab, keine weiteren parallelen Writes
- Catch: Toast „Bereinigung abgebrochen — anderes Gerät hat parallel geschrieben. Bitte erneut versuchen."

**Bekannte Einschränkung:** Bereits geschriebene PIFs bleiben geschrieben (kein Rollback). Transaktionale Integrität folgt in v1.4.0 mit dem Backup-Manifest.

---

## Fehlerbehandlung & UX

| Fall | Verhalten |
|---|---|
| Erfolg beim ersten Versuch | unsichtbar (wie heute) |
| 412 + Retry erfolgreich | unsichtbar |
| 412 nach allen Retries (Standard/Editor) | Toast „Cloud-Sync fehlgeschlagen — wird beim nächsten Stempel erneut versucht". Lokal bleibt der Eintrag, nächster regulärer Sync probiert es neu. Identisches Verhalten wie heute bei jedem anderen Sync-Fehler. |
| 412 im Cleanup | Cleanup-Schleife bricht ab. Toast „Bereinigung abgebrochen — anderes Gerät hat parallel geschrieben." |
| Sonstiger HTTP-Fehler (5xx, etc.) | wirft normale Exception → bestehender `addCloudErr`-/Toast-Pfad |
| Server liefert keinen ETag-Header zurück | Helper behandelt wie neue Datei (`If-None-Match: *`). Sollte gegen Nextcloud nie vorkommen; Test deckt den Pfad ab |

---

## Tests

Neue Suite `pifPutWithMerge` in `tests/test_LifeguardClock.html` mit mock-fetch:

1. **Erfolg beim ersten Versuch** — GET 200 + ETag „abc", PUT 200 → helper returns true, PUT mit `If-Match: abc`
2. **Neue Datei** — GET 404, PUT 201 → helper returns true, PUT mit `If-None-Match: *`
3. **412 + Retry erfolgreich** — PUT 412, dann erneuter GET + PUT 200 → helper returns true, `mergeFn` wurde 2× aufgerufen
4. **412 nach allen Retries** — PUT immer 412 → wirft Error
5. **maxRetries: 1 wirft sofort** — 412 mit `maxRetries: 1` → wirft beim ersten Versuch
6. **Server ohne ETag-Header** — GET 200 ohne ETag → behandelt wie neue Datei
7. **5xx beim PUT** — wirft Error mit HTTP-Status

Bestehende Tests, die `fetch` für PIF-Pfade mocken, müssen ggf. einen ETag-Header liefern, damit die Helper-Logik nicht den „neue Datei"-Pfad nimmt.

---

## Was sich NICHT ändert

- PIF-Dateiformat (`{ version, userId, userName, month, exported, entries }`)
- Service Worker (PIFs werden nicht gecached)
- Lokales Log (`lgc_log_YYYY-MM`) und dessen Sync-Trigger (Debounce, Background-Sync)
- Andere Cloud-Dateien (`lgc_users.json`, `lgc_types.json`, `lgc_config_*.json`)
- Verhalten bei Netzwerkfehlern oder vollständigem Server-Ausfall (Toast wie heute)
