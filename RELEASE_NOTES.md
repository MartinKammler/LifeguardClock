# Release Notes – LifeguardClock v1.3.7

## PIF-Sync-Status + Auto-Backup vor Wipes

---

## Überblick

Adressiert zwei Lücken, die im Melanie-Fall unsichtbaren Daten-Verlust
ermöglicht haben:

1. **PIF-Sync-Status war versteckt** im allgemeinen Cloud-Status, der
   sich auf Device-Backups bezog. PIFs (die operativ wichtigen Dateien
   pro Nutzer/Monat) konnten still scheitern, ohne dass die Status-Ampel
   rot wurde.
2. **Wipes** (Editor „Alles löschen", Admin „Alle Stempeldaten löschen",
   Admin „Gerät zurücksetzen") konnten pending Tablet-Pushes
   unwiderruflich löschen — z.B. einen AUTO-Stop, der noch nicht in der
   Cloud-PIF angekommen war.

---

## Was geändert wurde

**PIF-Sync-Status — eigener Topf**
- Neu: `lgc_pif_last_ok`, `lgc_pif_errors` (analog `lgc_cloud_*`)
- `pushUserPif` setzt bei Erfolg `markPifOk()`, bei Fehler `addPifErr()`
- `fetchUserPif` instrumentiert: 404 ist OK (PIF noch nicht erstellt),
  alle anderen Fehler landen in `lgc_pif_errors`
- `updateCloudStatus` zeigt jetzt zwei Zeitstempel (Device-Sync + PIF-Sync)
  und zwei separate Fehler-Banner. PIF-Fehler färben die Statusleiste
  rot — Device-OK reicht nicht mehr, um „alles grün" zu signalisieren
- `clear-pif-errors`-Action für den Reset-Button im PIF-Fehler-Banner

**Auto-Backup vor Wipes**
- Neue Helper-Funktion `downloadFullLocalBackup(label)`: sammelt alle
  `lgc_log_*`, `lgc_backup_*`, `lgc_state`, `lgc_users` aus localStorage
  und stößt einen JSON-Download an (Dateiname:
  `lgc_backup_<DEVICE_ID>_<timestamp>.json`)
- Wird automatisch vor `btn-clr`, `btn-clearstamps` und `btn-reset`
  ausgelöst. Confirm-Texte erwähnen das Backup ausdrücklich
- So gehen pending AUTO-Stops oder live-Stempel, die noch nicht in der
  Cloud-PIF sind, nicht unwiederbringlich verloren

**Editor „Alles löschen" — Tombstones bei PIFs**
- Wenn eine PIF-Datei geladen ist, werden beim „Alles löschen" alle
  Einträge tombstoned statt physisch entfernt. Sonst würde das Tablet
  beim nächsten Sync alle gelöschten Einträge wieder hochpushen
  (Re-Push-Schleife, siehe v1.3.5).
- Für lokal geladene Dateien (Drag&Drop, „Neue Datei") bleibt das alte
  Verhalten (physisch leeren)

**Admin-PW-Hint**
- Zeigt PIF-Fehler **bevor** Device-Fehler — PIF-Fehler sind kritischer,
  weil sie operative Nutzerdaten betreffen

**Service Worker:** `CACHE_NAME → lgc-shell-v43`.
**`APP_VERSION → 1.3.7`**.

---

## Wie das aussieht

Status-Banner zeigt jetzt z.B.:

```
🟢 OK
   Letzter Device-Sync: 25.5.2026, 22:18:50  Letzter PIF-Sync: 25.5.2026, 22:19:02
```

Wenn ein PIF-Push schiefgeht:

```
🔴 Fehler aufgetreten
   Letzter Device-Sync: 25.5.2026, 22:18:50  Letzter PIF-Sync: 25.5.2026, 18:30:12

   ⚠ 2 PIF-Sync-Fehler (Nutzerdaten!)        [PIF-Fehler löschen]
     22:30  PIF stefanie_kammler/2026-05: HTTP 423
     18:31  PIF melanie_stahr/2026-05: HTTP 500
```

---

## Datenmigration

**Keine.** Neue localStorage-Keys werden lazy beim ersten Push erstellt.
Reset-Funktionen erhalten `lgc_pif_last_ok` (analog `lgc_cloud_last_ok`).

---

## Restrisiken

- Auto-Backup-Dateien sammeln sich im Downloads-Ordner an — admins
  müssen selbst aufräumen
- Fehler-Logs sind auf je 20 Einträge begrenzt (FIFO) — bei Burst-Failures
  können ältere Fehler aus der UI fallen, aber das letzte
  `lgc_pif_last_ok` bleibt korrekt
- `_saveEntriesToCloudPif`, `savePifHrefs` und `runMonthCleanupCloud`
  haben jetzt 3-way merge (v1.3.6), aber ihre Fehler werden noch in den
  *Device*-Fehlertopf (`addCloudErr`) geschrieben statt PIF — kann mit
  v1.3.8 nachgezogen werden, falls relevant
