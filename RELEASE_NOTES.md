# Release Notes – LifeguardClock v1.3.15

## State-Log-Reconciliation: Doppelstart/Doppelstop verhindert

---

## Was neu ist

### Problem

In der Praxis trat folgender Fall auf: Nach einem 6-Stunden-Auto-Stop des
Sanitätsdienstes konnte ein Nutzer manuell nochmal stoppen — der Auto-Stop
und ein zusätzlicher Stop landeten beide im Log, mit überlappender
Session-Berechnung. Ähnlich bei Doppelstarts über zwei Geräte.

### Ursache

`handleAction` prüfte nur den lokalen `state`-Cache (`lgc_state` im
localStorage), nicht das tatsächliche Log. Wenn beide auseinanderlaufen
— etwa durch Cloud-Merge, Editor-Korrektur, gleichzeitige Aktion auf
mehreren Geräten — konnte ein bereits geschlossener Stempel erneut
gestoppt oder ein offener Stempel doppelt gestartet werden.

### Fix

`handleAction` reconciled jetzt zuerst `state` mit dem lokalen Log
(„Log gewinnt"). Danach greifen zwei neue Schranken:

| Aktion | Bedingung | Verhalten |
|---|---|---|
| `start` | Typ ist im Log bereits aktiv und hat **kein** `maxDurationMs` | Toast „bereits aktiv seit HH:MM", kein neuer Eintrag |
| `start` | Typ ist aktiv und hat `maxDurationMs` (Wach-/Sanitätsdienst) | wie bisher: „Verlängern"-Pfad |
| `stop` | Typ ist im Log nicht aktiv | Toast „nicht aktiv", kein neuer Eintrag |
| `stop` | Typ ist aktiv | wie bisher: Stop wird geschrieben |

### Side-Effect: Cross-Device-Konflikte

Wenn Tablet A einen Start in die Cloud schreibt und Tablet B beim
nächsten PIF-Sync diesen Start im Log sieht, blockiert Tablet B jetzt
einen weiteren Start für denselben Typ. Bisher wäre er trotzdem möglich
gewesen, weil Tablet B's `state` den Cloud-Start noch nicht reflektierte.

### Bekannte Einschränkung

Echte gleichzeitige Klicks auf zwei Geräten (Sekundenbruchteil) können
weiterhin in zwei parallelen Sessions resultieren — Cloud-side Locking
ist nicht implementiert. In der DLRG-Praxis sehr unwahrscheinlich.

---

## Technische Details

| Datei | Änderung |
|---|---|
| `lifeguardclock.js` | `handleAction` reconciled state↔Log, neue start/stop-Schranken |

---

## Service Worker

- `CACHE_NAME`: `lgc-shell-v1.3.15` (automatisch aus `APP_VERSION` abgeleitet)

## Migration / Update-Hinweise

Keine Konfigurationsänderungen erforderlich.
