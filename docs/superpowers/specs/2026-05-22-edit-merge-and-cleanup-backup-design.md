# Design: Edit-Merge mit updatedAt + Monatsbereinigung-Backup

**Datum:** 2026-05-22
**Findings:** #3 (Edit-Merge) + #2 (Cleanup-Backup) aus dem externen v1.2.5-Review
**Geplante Version:** 1.2.7

---

## Ziel

Zwei verwandte Datenintegritäts-Lücken schließen:

1. **Editor-Korrekturen propagieren nicht.** `mergeUserEntries` betrachtet bei
   ID-Kollision nur „Eintrag existiert lokal → Cloud ignorieren". Wenn der Editor
   einen Eintrag korrigiert (Zeitstempel, Typ, Aktion), gleicht das Tablet beim
   nächsten Sync nichts ab — die alte Version bleibt lokal hängen.

2. **Monatsbereinigung ist nicht atomar.** `runMonthCleanupCloud` schreibt mehrere
   PIFs sequentiell. Schlägt ein Schreibvorgang fehl, bleibt der bereits
   geschriebene Anteil in der Cloud. Kein Rollback, kein Backup, kein
   Wiederherstellungs-Pfad.

Beide Probleme werden in v1.2.7 adressiert.

---

## Scope

**Im Scope:**
- `updatedAt`-Feld pro Eintrag (optional, ISO-String)
- Editor setzt `updatedAt` bei jeder In-Place-Mutation eines bestehenden Eintrags
- `mergeUserEntries` respektiert `updatedAt` für ID-Kollisionen
- `runMonthCleanupCloud` schreibt vor dem Cleanup ein Backup-Snapshot in `cleanup_backups/`
- Bei Fehler im Cleanup-Schreibvorgang: automatischer Rollback auf den Backup-Stand

**Nicht im Scope (separates Thema, später):**
- **Löschungs-Propagation:** Wenn der Editor einen Eintrag löscht, fehlt er nur
  in der Cloud-PIF. Tablets, die diesen Eintrag lokal haben, behalten ihn. Eine
  saubere Lösung bräuchte Tombstones (`_deleted: true`-Marker), was das
  PIF-Format und mehrere Code-Pfade verändert. Für v1.2.7 bewusst ausgeklammert.
- **Konflikt-UI bei parallelen Edits:** Da praktisch nur ein einziger Nutzer den
  Editor nutzt (lokaler Laptop), sind echte Edit-Kollisionen vernachlässigbar.
  Algorithmus ist „neueres `updatedAt` gewinnt" — Last-Writer-Wins.
- **Backup-Retention:** Backups akkumulieren in `cleanup_backups/`. Manuelle
  Bereinigung im Cloud-File-Manager bei Bedarf. Bei monatlichem Cleanup-Rhythmus
  ~12 Files/Jahr — überschaubar.
- **Manueller Restore-Button:** Wenn ein altes Backup zurückgespielt werden soll,
  geschieht das über den Editor selbst (Backup-Datei laden, PIF-Inhalte
  bearbeiten/PUT). Kein eigener UI-Pfad in v1.2.7.

---

## Datenmodell-Erweiterung

Optionales Feld `updatedAt` (ISO-Timestamp) pro Eintrag:

```js
{
  id: 'abc',
  nutzer: 'Max',
  typ: 'wachdienst',
  aktion: 'start',
  zeitstempel: '2026-05-21T10:00:00.000Z',
  dauer_ms: 7200000,
  updatedAt: '2026-05-22T08:15:00.000Z',  // NEU – optional
}
```

**Bei welchen Aktionen wird gesetzt:**
- Editor-Eintrag-Maske ändert `nutzer`/`typ`/`aktion`/`zeitstempel` (`editor-app.js:1563`)
- Validation-Quickfix korrigiert Start/Stop-Paar-Zeiten (`editor-app.js:1096-1098`)
- Weitere `getEntryById`-basierte Mutationen, falls im Code identifiziert

**Nicht gesetzt:**
- Neu erstellte Einträge (haben keine alte Version, brauchen kein Update-Tracking)
- Importierte Einträge aus Cloud-Merges (Cloud-`updatedAt` wird übernommen)

**Helper:**

```js
function markEntryUpdated(entry) {
  entry.updatedAt = new Date().toISOString();
}
```

Wird an allen Editor-Mutations-Stellen aufgerufen.

---

## Neue `mergeUserEntries`-Logik

Aktuell (`lifeguardclock.js:1626-1648`): Cloud-Eintrag wird ignoriert wenn ID
lokal existiert.

Neu: Bei ID-Kollision Cloud-Eintrag übernehmen wenn `cloudEntry.updatedAt`
neuer als `localEntry.updatedAt`.

```js
function mergeUserEntries(cloudEntries) {
  if (!Array.isArray(cloudEntries) || !cloudEntries.length) return false;
  const _cutoff = CONFIG.logStartDate;
  const localLog = normalizeImportedEntries(getLog());
  const importedLog = normalizeImportedEntries(
    _cutoff ? cloudEntries.filter(e => !e.zeitstempel || e.zeitstempel >= _cutoff) : cloudEntries
  );
  // (Normalisierungs-Warnings unverändert)

  const localById = new Map(localLog.entries.map(e => [String(e.id), e]));
  let updatedCount = 0;
  const newEntries = [];

  for (const ce of importedLog.entries) {
    const local = localById.get(String(ce.id));
    if (!local) {
      newEntries.push(ce);
      continue;
    }
    if (ce.updatedAt && (!local.updatedAt || ce.updatedAt > local.updatedAt)) {
      Object.assign(local, ce);
      updatedCount++;
    }
  }

  const changed = localLog.normalizedCount > 0 || newEntries.length > 0 || updatedCount > 0;
  if (!changed) return false;
  const merged = newEntries.length
    ? [...localLog.entries, ...newEntries].sort(compareLogEntries)
    : localLog.entries;
  saveLog(merged);
  return true;
}
```

**Semantik-Tabelle:**

| Cloud `updatedAt` | Lokal `updatedAt` | Vergleich | Aktion |
|---|---|---|---|
| gesetzt | nicht gesetzt | — | Cloud gewinnt, lokal ersetzen |
| gesetzt | gesetzt | Cloud > lokal | Cloud gewinnt, lokal ersetzen |
| gesetzt | gesetzt | Cloud ≤ lokal | lokal bleibt |
| nicht gesetzt | gesetzt | — | lokal bleibt (war später editiert) |
| nicht gesetzt | nicht gesetzt | — | lokal bleibt (Status quo, beide ungeändert) |

ISO-Strings sind lexikographisch vergleichbar — kein `Date.parse` nötig.

---

## Cleanup-Backup-Ablauf

`runMonthCleanupCloud()` bekommt einen Backup-Schritt vor den Schreibvorgängen
und einen Rollback-Pfad im Fehlerfall.

**Ablauf:**

```
1. PROPFIND + parallel GET aller PIFs (wie bisher, mit ETags via pifEtags-Map)
2. NEU: Backup-Snapshot erstellen
   - MKCOL cleanup_backups/ (idempotent, .catch(() => {}))
   - Backup-URL bauen: {base}/cleanup_backups/lgc_backup_YYYYMMDD_HHMMSS.json
   - Body: {
       version: 1,
       createdAt: <iso>,
       sourcePifs: {
         "<href>": { etag, pif },
         ...
       }
     }
   - davPutJsonWithEtag(backupUrl, body, null, creds) → If-None-Match: *
   - Bei Fehler: Cleanup-Operation abbrechen, Toast „Backup-Datei konnte nicht
     angelegt werden — Cleanup abgebrochen"
3. Cleanup-Analyse (cross-month, short-pairs, anwesenheit) — unverändert
4. NEU: Schreibvorgänge in try/catch, mit Tracking welche Files geschrieben wurden
   const writtenModified = [];
   const writtenNew = [];
   try {
     for (const [href, pif] of Object.entries(modifiedPifs)) {
       await davPutJsonWithEtag(url, buildPifOutput(pif), pifEtags[href] || null, creds);
       writtenModified.push({ href, url });
     }
     for (const [filename, pif] of Object.entries(newPifs)) {
       await davPutJsonWithEtag(`${base}/${filename}`, buildPifOutput(pif), null, creds);
       writtenNew.push({ filename, url: `${base}/${filename}` });
     }
   } catch (e) {
     await rollbackCleanup(backupData, writtenModified, writtenNew, creds, e);
     return;
   }
5. Erfolg: Backup BLEIBT in cleanup_backups/, normaler Erfolgs-Toast wie bisher
```

**Rollback-Funktion:**

```js
async function rollbackCleanup(backupData, writtenModified, writtenNew, creds, origError) {
  let restoreFailures = 0;
  // Modifizierte Files: zurück auf Backup-Stand schreiben
  for (const { href, url } of writtenModified) {
    try {
      const original = backupData.sourcePifs[href]?.pif;
      if (!original) { restoreFailures++; continue; }
      await davPutJsonWithEtag(url, original, null, creds);  // null = If-None-Match: * NEIN, hier wollen wir überschreiben
    } catch { restoreFailures++; }
  }
  // Neu erstellte Files: löschen (existierten vor Cleanup nicht)
  for (const { url } of writtenNew) {
    try {
      await fetch(url, { method: 'DELETE', headers: { Authorization: cloudAuth(creds) } });
    } catch { restoreFailures++; }
  }
  if (restoreFailures === 0) {
    showToast(`Bereinigung fehlgeschlagen (${origError.message}) — Stand vor Cleanup wiederhergestellt`);
  } else {
    showToast(`Bereinigung fehlgeschlagen — Wiederherstellung unvollständig (${restoreFailures} Datei(en)). Backup: cleanup_backups/${backupName}`);
  }
}
```

**Wichtig: ETag-Verhalten beim Rollback.** Der Rollback überschreibt bewusst
ohne ETag-Prüfung (`null` als etag-Parameter → If-None-Match: *). 

⚠ **Problem:** `If-None-Match: *` würde 412 werfen, wenn die Datei existiert
(was sie nach dem Erst-Schreiben tut). Wir brauchen für den Rollback ein
**unconditional PUT** — also weder `If-Match` noch `If-None-Match`. Das ist eine
neue Variante, die in `davPutJsonWithEtag` aktuell nicht vorgesehen ist.

**Lösung:** Neue Variante `davPutJsonForce(url, content, creds)` in beiden Files
(lifeguardclock.js + editor-app.js), die ohne If-*-Header schreibt. Wird nur
vom Rollback-Pfad genutzt. Klar dokumentiert als „Notfall-Schreiboperation,
nicht für reguläre Sync-Pfade".

```js
async function davPutJsonForce(url, content, creds) {
  const resp = await fetch(url, {
    method: 'PUT',
    headers: { Authorization: cloudAuth(creds), 'Content-Type': 'application/json' },
    body: JSON.stringify(content),
  });
  if (!resp.ok) throw new Error(`Force PUT ${url}: HTTP ${resp.status}`);
}
```

**Bekannte Einschränkung beim Rollback:** Wenn zwischen Cleanup-Start und
Rollback ein anderes Gerät in eine bereits geschriebene PIF gestempelt hat,
würde der Rollback dessen Stempel überschreiben. Akzeptiert, weil der Cleanup
ohnehin schon Inkonsistenz produziert hat und ein definierter Zustand besser
ist als ein zufälliger Mischzustand. Edge-Case wird im Code kommentiert.

---

## Betroffene Dateien

| Datei | Änderung |
|---|---|
| `lifeguardclock.js` | `mergeUserEntries` neu; `davPutJsonForce` neu (für Symmetrie mit editor-app.js) |
| `editor-app.js` | `markEntryUpdated`-Helper neu; `markEntryUpdated`-Aufrufe an Mutations-Stellen; Backup-Snapshot in `runMonthCleanupCloud`; Rollback-Funktion `rollbackCleanup`; `davPutJsonForce` neu |
| `tests/test_LifeguardClock.html` | Neue Suite `mergeUserEntries (updatedAt)` mit 7 Tests |

Keine Änderung am PIF-Format selbst. `updatedAt` ist optional, bestehende PIFs
bleiben gültig. Keine Migration nötig.

---

## Tests

**Neue Suite `mergeUserEntries (updatedAt)`** in `tests/test_LifeguardClock.html`:

1. Cloud-Eintrag mit neuerem `updatedAt` ersetzt lokalen
2. Cloud ohne `updatedAt`, lokal ohne — lokal bleibt unverändert (Status quo)
3. Cloud ohne `updatedAt`, lokal mit — lokal bleibt (Editor-Edit war später, Cloud ist alt)
4. Beide haben `updatedAt`, Cloud älter — lokal bleibt
5. Beide haben `updatedAt`, Cloud gleich — lokal bleibt (idempotent)
6. Neue ID aus Cloud (kein Match lokal) — angehängt wie bisher
7. Mehrere Einträge gemischt — manche neu, manche updated, manche unverändert; saveLog-Inhalt geprüft

**Keine Cleanup-Backup-Tests in v1.2.7:** Das Backup-/Rollback-Verhalten braucht
komplexe Fetch-Mock-Sequenzen (PROPFIND, mehrere GET, MKCOL, mehrere PUT, im
Fehlerfall mehrere weitere PUTs/DELETEs). Aufwand vs. Risiko: Cleanup ist eine
manuelle Operation, fehlersensible Code-Pfade werden via Code-Review abgesichert.
Falls sich in der Praxis Probleme zeigen, kommen Tests in v1.2.8.

---

## Was sich NICHT ändert

- PIF-Dateiformat (`updatedAt` ist optional pro Eintrag)
- Service Worker (Backups werden nicht gecached, gleicher Cross-Origin-Network-Only-Pfad)
- Datenbankmigration: keine — alte Einträge ohne `updatedAt` funktionieren weiter
- Stempel-Pfad (`pushUserPif`, `_saveEntriesToCloudPif`) — keine Änderung
- Cleanup-Erfolgs-Ablauf (Backup bleibt im Erfolgsfall liegen)
- Andere Cloud-Dateien (`lgc_users.json`, `lgc_types.json`, etc.)
