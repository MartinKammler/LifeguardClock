# Release Notes – LifeguardClock v1.2.7

## Editor-Korrekturen propagieren + Monatsbereinigung mit Backup

---

## Überblick

Zwei datenintegritätskritische Verbesserungen:

1. **Editor-Korrekturen kommen jetzt auf den Tablets an.** Wenn der Editor einen
   Eintrag verändert (Zeitstempel-Korrektur, Aktion-Wechsel, Validierungs-Quickfix),
   markiert er ihn mit `updatedAt`. Tablets übernehmen die Korrektur beim nächsten
   Cloud-Sync. Bisher: ID schon lokal vorhanden → Cloud-Update wurde still ignoriert.

2. **Monatsbereinigung ist jetzt atomar.** Vor jedem Cleanup wird ein Backup-Snapshot
   aller PIFs in einen `cleanup_backups/`-Ordner geladen. Schlägt ein Schreibvorgang
   fehl, wird der vorherige Stand automatisch wiederhergestellt — entweder vollständig
   oder mit klarem Hinweis auf das Backup-File für manuelle Wiederherstellung.

---

## Änderungen im Detail

### `updatedAt`-Propagation

**Neues optionales Feld pro Eintrag:**

```json
{
  "id": "abc",
  "nutzer": "Max",
  "typ": "wachdienst",
  "aktion": "start",
  "zeitstempel": "2026-05-21T10:00:00.000Z",
  "updatedAt": "2026-05-22T08:15:00.000Z"
}
```

Der Editor setzt `updatedAt` automatisch bei jeder In-Place-Mutation eines bestehenden
Eintrags (5 Code-Stellen):

- `applyOrphanStopFix` (`dauer_ms`-Recalc bei verwaistem Stop)
- `applyShortPairFix` (Zeitstempel-Korrektur bei Kurzpaar)
- Modal-Edit (Nutzer/Typ/Aktion/Zeitstempel ändern)
- Paired-Stop-Recalc (wenn ein Start-Zeitstempel geändert wird, bekommt der gepaarte
  Stop einen neuen `dauer_ms` + `updatedAt`)

**Neue `mergeUserEntries`-Logik:**

| Cloud `updatedAt` | Lokal `updatedAt` | Vergleich | Aktion |
|---|---|---|---|
| gesetzt | nicht gesetzt | — | Cloud gewinnt, lokal ersetzen |
| gesetzt | gesetzt | Cloud > lokal | Cloud gewinnt, lokal ersetzen |
| gesetzt | gesetzt | Cloud ≤ lokal | lokal bleibt |
| nicht gesetzt | gesetzt oder nicht | — | lokal bleibt |

Das Replace nutzt Ref-Swap (`array[idx] = cloudEntry`) statt `Object.assign` — dadurch
werden auch Felder gelöscht, die der Editor entfernt hat (z.B. `dauer_ms` nach
Aktion-Wechsel von Stop auf Start).

**Backward-Compat:** Einträge ohne `updatedAt` funktionieren wie bisher. Keine
Migration nötig.

### Monatsbereinigung mit Backup & Rollback

**Ablauf in `runMonthCleanupCloud`:**

1. PROPFIND + GET aller PIFs (mit ETag-Erfassung wie in v1.2.6)
2. **NEU: Snapshot aller PIFs in `pifMapOriginal` vor jeder Mutation**
3. Cleanup-Analyse (Kurzpaare, Cross-Month-Moves, Anwesenheits-Blöcke)
4. **NEU: Backup-PUT** in `cleanup_backups/lgc_backup_YYYYMMDD_HHMMSS.json` —
   enthält für jedes PIF den Original-Inhalt + ETag
5. Schreibvorgänge der bereinigten PIFs (sequentiell, ETag-geschützt)
6. **Bei Erfolg:** Backup-Datei bleibt für späteren Reference in der Cloud
7. **Bei Fehler:** Automatischer Rollback
   - Bereits modifizierte PIFs: force-PUT auf Backup-Stand
   - Neu erstellte PIFs (z.B. aus Cross-Month-Move): DELETE
   - Failure-Counter unterscheidet sauberen vs. teilweisen Restore
   - Toast: "Bereinigung fehlgeschlagen — Stand vor Cleanup wiederhergestellt"
     bzw. "...Wiederherstellung unvollständig (N Datei(en)). Backup: ..."

### Bekannte Einschränkungen (bewusst nicht in Scope)

- **Löschungs-Propagation:** Wenn der Editor einen Eintrag komplett löscht, fehlt er
  zwar in der Cloud-PIF, bleibt aber auf Tablets im lokalen Log liegen. Saubere Lösung
  bräuchte Tombstones (`_deleted`-Marker im PIF-Format). Separates Thema.
- **Backup-Retention:** Backups akkumulieren in `cleanup_backups/`. Manuelle
  Bereinigung im Cloud-File-Manager bei Bedarf (~12 Files/Jahr bei monatlichem Cleanup).
- **Race beim Rollback:** Wenn zwischen Cleanup-Start und Rollback ein anderes Gerät
  in eine modifizierte PIF stempelt, überschreibt der Rollback diesen Stempel.
  Akzeptiert: definierter Pre-Cleanup-Zustand > zufälliger Mischzustand.

---

## Tests

8 neue Tests in `tests/test_LifeguardClock.html` Suite `mergeUserEntries (updatedAt)`:

1. Cloud-Eintrag mit neuerem `updatedAt` ersetzt lokalen
2. Cloud ohne `updatedAt`, lokal ohne — lokal bleibt (Status quo)
3. Cloud ohne `updatedAt`, lokal mit — lokal bleibt (Editor war später)
4. Beide haben `updatedAt`, Cloud älter — lokal bleibt
5. Beide haben gleiches `updatedAt` — idempotent
6. Neue ID aus Cloud — angehängt wie bisher
7. Mischung neu + updated + unverändert — alle Pfade korrekt
8. **Cloud löscht `dauer_ms` (aktion stop→start)** — lokal verliert `dauer_ms` auch
   (Regression-Test für die Ref-Swap-Implementierung)

Keine automatisierten Tests für die Cleanup-Backup-Logik (bewusste Trade-off-Entscheidung
in der Spec — Cleanup ist eine manuelle Operation, fetch-mock-Aufwand vs. Risiko).

---

## Service Worker

- `CACHE_NAME` auf `lgc-shell-v32` erhöht.

## Version

- `APP_VERSION = '1.2.7'`
