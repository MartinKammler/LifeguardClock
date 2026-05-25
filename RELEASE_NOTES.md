# Release Notes – LifeguardClock v1.3.10

## Hotfix: ⚠-Markierungen auf legitimen Live-Pairs verschwunden

---

## Was war kaputt

Die Tabellen-Validation `validatePairs` im Editor übersprang
Tombstones nicht. Wenn in der Cloud-PIF zwischen einem Live-Start und
einem Live-Stop tombstonete Einträge der gleichen Person/Typ lagen,
„zerschoss" die Walk-Logik das echte Paar:

```
14:30 start (LIVE)          → openStart = 14:30
15:06 start (Tombstone)     → "double start!" — flagt 14:30 mit ⚠
15:06 stop  (Tombstone)     → pair, openStart=null
...
18:20 stop  (LIVE)          → "stop ohne start!" — flagt 18:20 mit ⚠
```

Im Display fielen die Tombstones weg (visibleLog filtert sie korrekt),
aber die Warnungen blieben auf den legitimen Einträgen sichtbar — ohne
nachvollziehbaren Grund für den User.

---

## Fix

Eine Zeile in `validatePairs`:

```diff
  for (const e of log) {
+   if (e.deleted) continue;
    const k = `${e.nutzer}|${e.typ}`;
    ...
  }
```

Damit verhält sich die Tabellen-Validation konsistent zum Rest der
Tombstone-Filterung (visibleLog, buildValidationIssues, removeShortPairs,
removeOrphanStops, pushUserPif). Eine Klasse von „vergessen den
Tombstone-Filter zu setzen"-Bug — Geschwister von v1.3.8 normalizeLogEntries.

**Service Worker:** `CACHE_NAME → lgc-shell-v46`.
**`APP_VERSION → 1.3.10`**.

---

## Datenmigration

**Keine.** Reine Display-Logik. Nach Reload sind die fälschlichen
⚠-Markierungen weg.

---

## Restrisiken

- Keine. Reiner UI-Fix.
