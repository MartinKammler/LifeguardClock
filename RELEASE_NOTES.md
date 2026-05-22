# Release Notes – LifeguardClock v1.2.10

## Editor: Speichern übersteht kurzfristige Datei-Locks

---

## Überblick

Beim Speichern im Editor (`editor.html`) schlug ein `saveToCloud`-PUT sofort
fehl, wenn gerade ein anderer Sync-Client (Tablet-Hintergrund-Sync alle 5 min,
Nextcloud-Desktop-Client) die gleiche PIF-Datei lesend geöffnet hatte.
Der Server antwortete mit HTTP 423 (FileLocked) und der Editor meldete
„Speichern fehlgeschlagen".

Mit Redis als Locking-Backend (statt dem früheren DB-Advisory-Locking) ist
dieses Verhalten jetzt korrekt und vorhersehbar. Der Editor muss diese
Kurzsperren selbst abfangen.

---

## Änderungen im Detail

### `editor-app.js`

**Neuer Helper:**
```js
const _sleep = ms => new Promise(r => setTimeout(r, ms));
```

**`davPutJsonWithEtag`** – 423 wirft jetzt einen typisierten Fehler:
```js
if (resp.status === 423) {
  throw Object.assign(new Error('Datei gesperrt'), { code: 'FILE_LOCKED' });
}
```

**`pifPutWithMerge`** – Retry bei FILE_LOCKED (1,5 s Pause vor nächstem Versuch):
```js
if (e.code === 'ETAG_CONFLICT' || e.code === 'FILE_LOCKED') {
  if (attempt + 1 < maxRetries) {
    if (e.code === 'FILE_LOCKED') await _sleep(1500);
    continue;
  }
  ...
}
```

**`saveToCloud`** – bis zu 4 Versuche mit 1,5 s Pause bei 423:
```js
for (let attempt = 0; attempt < 4; attempt++) {
  if (attempt > 0) await _sleep(1500);
  const r = await fetch(cloudFileUrl, { method: 'PUT', headers, body });
  if (r.ok)             { lastErr = null; break; }
  if (r.status === 423) { lastErr = new Error('HTTP 423 – Datei gesperrt'); continue; }
  throw new Error(`HTTP ${r.status}`);
}
```

**`savePifHrefs`** – gleiche Retry-Logik für Validierungs-Fixes.

---

## Datenmigration

**Keine.** Bestehende Daten bleiben unverändert.

---

## Service Worker

- `CACHE_NAME` auf `lgc-shell-v35` erhöht.

## Version

- `APP_VERSION = '1.2.10'`
