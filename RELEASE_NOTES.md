# Release Notes – LifeguardClock v1.3.8

## Kritischer Hotfix: Tombstones überlebten den Editor-Reload nicht

---

## Was schiefging

Nach v1.3.5 (Tombstones) und v1.3.7 (PIF-Status) waren die Tombstone-
Markierungen zwar im PIF korrekt gespeichert — beim nächsten Editor-Load
verschwanden sie aber wieder, weil die Normalisierung beim Import die
`deleted`-Flag verworfen hat. Ergebnis: Editor-Löschungen kamen beim
Reload „lebend" zurück, als wäre nie etwas gelöscht worden.

`normalizeLogEntries` (editor-app.js) hat bisher pro Eintrag ein neues
Objekt mit nur den fest definierten Feldern (`id`, `nutzer`, `typ`,
`aktion`, `zeitstempel`, `dauer_ms`) gebaut. Optionale Flags wie
`deleted`, `deletedAt`, `auto` und `extend` fielen dabei einfach raus.

---

## Was geändert wurde

**Eine Zeile:**

```diff
- const n = { id: e.id ?? fallbackId, nutzer: e.nutzer, typ: e.typ, aktion: e.aktion, zeitstempel: e.zeitstempel };
- if (typeof e.dauer_ms === 'number') n.dauer_ms = e.dauer_ms;
- return n;
+ return { ...e, id: e.id ?? fallbackId };
```

→ Alle Felder werden jetzt durchgereicht, nur die ID wird notfalls
neu generiert.

Betrifft die drei Load-Pfade `loadFromCloud`, `loadFile` und
`fetchAndValidate`. Dadurch:
- Tombstones überleben Reload → Löschungen bleiben permanent
- Auto-Stops überleben → kein zukünftiger Display-Bug durch verlorene
  `auto`-Flag
- Validierungs-Panel sieht jetzt korrekte Tombstone-Markierungen → keine
  False-Positives mehr durch übersehene Löschungen

**Service Worker:** `CACHE_NAME → lgc-shell-v44`.
**`APP_VERSION → 1.3.8`**.

---

## Test-Reihenfolge

1. Editor laden (PWA oder Browser) — nach SW-Update läuft v1.3.8
2. Eintrag löschen → Save → PIF hat `deleted: true`
3. Editor neu laden / Seite refreshen
4. Eintrag bleibt weg ✓

Wenn du noch Reste aus den letzten Tagen siehst, die fälschlich „wieder
da" sind: sie sind seit der ersten Tombstone-Setzung im PIF korrekt
markiert — der Editor zeigt sie ab v1.3.8 endlich wieder ausgeblendet.

---

## Datenmigration

**Keine.** Bestehende PIFs mit Tombstones funktionieren ab v1.3.8 wie
geplant. Falls in den letzten Sitzungen Einträge versehentlich
„wiederbelebt" wurden (weil der Reload den Flag stripte und ein
nachträglicher Save überschrieben hat), müssen sie manuell noch einmal
gelöscht werden — diesmal sticky.

---

## Restrisiken

- Keine — der Fix ist eine Erweiterung der Feld-Passthrough-Liste, kein
  Verhaltens-Wechsel an der Speicherlogik.
