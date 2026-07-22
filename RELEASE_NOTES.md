# Release Notes – LifeguardClock v1.5.1

## Bugfix-Release: App-Start-Crash bei voller localStorage-Quota + UTC-Anzeige im Admin-Edit-Modal

---

Reines Bugfix-Release mit zwei Fixes in der Stempeluhr. Der wichtigere behebt einen
Produktionsausfall: Nach mehreren Wochen Saisonbetrieb lief der localStorage voll und
die App startete nicht mehr (eingefrorene Uhr, totes PIN-Pad). Der zweite behebt einen
Zeitzonen-Fehler im Edit-Modal des Admin-Tabs. Keine Konfigurationsänderung nötig.

## Was behoben ist

### 1. Volle localStorage-Quota killt den App-Start (Produktionsausfall 20.–22.07.)

Die Stempeluhr schreibt bei jedem Start und jeder Änderung ein lokales Tages-Backup
(`lgc_backup_JJJJ-MM-TT`) — eine Voll-Kopie des Monatslogs, in der Saison ~100 KB pro
Tag. Diese Backups wurden **nie gelöscht**: Nach ~10 Wochen Betrieb war die
localStorage-Quota der WebView (~10 MB) erschöpft.

Der Backup-Aufruf beim App-Start lief ungeschützt im Top-Level des Scripts. Der
`QuotaExceededError` brach damit die **komplette App-Initialisierung** ab, bevor
Uhr-Timer und Keypad-Listener registriert waren. Sichtbares Fehlerbild:

- Uhr steht dauerhaft bei **00:00:00**, Datum zeigt „Lade..."
- PIN-Pad wird angezeigt, reagiert aber nicht — **kein Login möglich**

Fix:

| Änderung | Wirkung |
|---|---|
| `pruneOldBackups()` | Nur die neuesten **7 Tages-Backups** bleiben erhalten (~800 KB statt unbegrenzt) |
| `try/catch` um das Backup-Schreiben | Ein Quota-Fehler kann den App-Start nie wieder abbrechen |
| Notfall-Prune + Retry | Ist die Quota trotz Retention voll, werden alle Backups geopfert und einmal neu geschrieben — das Backup ist verzichtbar, der App-Start nicht |

Die Monatslogs (`lgc_log_*`), Nutzerliste und Cloud-Konfiguration sind von der
Aufräumlogik nicht betroffen.

### 2. Edit-Modal: Anzeige in lokaler Zeit

Im Admin-Tab der Stempeluhr („Bearbeiten" bei einem Nutzer) wurden die Zeitstempel im
Bearbeitungs-Modal bisher in **UTC** angezeigt, beim Speichern aber als **lokale Zeit**
interpretiert:

- Ein Stempel um **19:00 Uhr** (Sommerzeit) erschien im Modal als „17:00".
- Wer relativ zum angezeigten Wert korrigierte (z. B. „5 Minuten später" → 17:05 eingab),
  speicherte real **17:05 statt 19:05** — eine Verschiebung um den Zeitzonen-Offset
  (2 h während der Sommerzeit) bei jeder Korrektur.

Jetzt zeigt das Feld die **lokale Zeit sekundengenau** an (neue Funktion
`isoToLocalInput`, analog zur bereits korrekten Implementierung im Editor). Der
Speicherweg war korrekt und bleibt unverändert; unverändertes Öffnen + Speichern
verschiebt nichts.

**Hinweis:** Bereits über das Modal „korrigierte" Einträge aus der Vergangenheit können
um 1–2 h verschoben sein — bei Bedarf im Editor prüfen (betrifft nur manuell im
Admin-Modal geänderte Zeitstempel, nicht normale Stempelungen).

## Tests

Neun neue Regressionstests: fünf für Backup-Retention und Quota-Resilienz (Suite
„writeLocalBackup"), vier für die lokale Zeitanzeige (Suite „isoToLocalInput", inkl.
verlustfreiem Anzeige→Speichern-Roundtrip). Test-Mock `localStorage` um
`key()`/`length` ergänzt. Alle Suiten grün (806 Tests).

## Service Worker

`CACHE_NAME` wird automatisch aus `APP_VERSION` abgeleitet: **`lgc-shell-v1.5.1`**. Beim
nächsten Laden aktualisiert sich die PWA (ggf. zweimal neu laden, bis der neue Service
Worker greift).

## Update / Migration

- Keine Konfigurationsänderung nötig.
- Betrifft nur die **Stempeluhr**; Dashboard, Editor und Admin-Verwaltung sind unverändert.
- Auf Geräten, deren localStorage bereits voll ist, greift die Aufräumlogik beim ersten
  Start der neuen Version automatisch (Notfall-Prune + Retry). Ein manuelles Eingreifen
  ist nicht nötig.

## Bekannte Einschränkungen

- Historisch über das Admin-Modal bearbeitete Zeitstempel werden nicht automatisch
  rückkorrigiert (siehe Hinweis oben).
- Lokale Tages-Backups älterer Tage (> 7 Tage) stehen nach dem Update nicht mehr im
  Admin-Tab „Backups" zur Verfügung — die Monatslogs selbst bleiben vollständig erhalten.
