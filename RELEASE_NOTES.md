# Release Notes – LifeguardClock v1.3.11

## Kritisch: Dashboard ignoriert jetzt Tombstones

---

## Was war kaputt

Beim Import von PIF-Dateien (File-Load, Ordner-Load, Cloud-Load) hat
`dashboard-app.js` Tombstones (`deleted: true`) wie normale Einträge
behandelt:

- Stundensummen pro Person/Typ enthielten gelöschte Pairs
- Pair-Walk berechnete Dauern aus tombstoneten Start/Stop-Zeitstempeln

Editor zeigte korrekte Werte, Dashboard meldete zu hohe — gefährlich
weil das Dashboard für die Stunden-Auswertung der Hauptzugang ist.

---

## Fix

Single-Choke-Point in `takeUniqueImportedEntries` — das wird von allen
drei Import-Pfaden (`processFiles` für File/Ordner sowie Cloud-Load)
aufgerufen:

```diff
  for (const entry of entries) {
+   if (entry.deleted) continue;  // Tombstones nicht ins Dashboard übernehmen
    const key = String(entry.id);
    if (seenEntryIds.has(key)) continue;
    seenEntryIds.add(key);
    uniqueEntries.push(entry);
  }
```

Zusätzlich defensive Filterung in `buildDB` Pair-Walk:

```diff
  for (const e of log) {
+   if (e.deleted) continue;  // defensiv falls neue Load-Pfade kommen
    if (!e.nutzer || !e.typ) continue;
    ...
  }
```

Beide Stellen sind nötig: der eine schützt die Daten-Pipeline, der
andere die Auswertungs-Pipeline. Defense in depth.

**Service Worker:** `CACHE_NAME → lgc-shell-v47`.
**`APP_VERSION → 1.3.11`**.

---

## Datenmigration

**Keine.** Reine Read-Path-Korrektur. PIFs bleiben unverändert.

---

## Vorhergehende Tombstone-Filter-Lücken — jetzt komplett

| Release | Lücke | Status |
|---|---|---|
| v1.3.8 | `normalizeLogEntries` (Editor-Load) stripte deleted-Flag | gefixt |
| v1.3.10 | `validatePairs` (Editor-Tabelle) hatte keinen Filter | gefixt |
| v1.3.11 | `dashboard-app.js` Import + Pair-Walk hatten keinen Filter | gefixt |

Damit sollten Tombstones jetzt überall im System konsistent
behandelt werden.

---

## Restrisiken

- Keine — eine Filter-Erweiterung, kein Verhaltens-Wechsel an Daten
  oder Speicher.
