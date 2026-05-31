# Release Notes – LifeguardClock v1.4.1a

## Editor: korrekte Dauern beim Speichern + Plausibilitäts-Gate

---

Folge-Release zu v1.4.1. Behebt, dass im Editor gespeicherte Dauern im Widerspruch
zu ihren eigenen Zeitstempeln stehen konnten. Keine Konfigurationsänderung nötig.

## Was neu ist

### 1) Dauern werden beim Speichern aus dem aktuellen Stand abgeleitet

**Problem:** Die Dauer eines Stops (`dauer_ms`) war ein gespeicherter Snapshot, der nur
beim direkten Editieren der Zeit neu berechnet wurde. Beim **Umbauen** eines Tages
(Einträge löschen, hinzufügen, verschieben) oder bei **Auto-Stops** blieb die alte Dauer
stehen — sie konnte dann gegen einen falschen, früheren Start gebunden sein (real
beobachtet: ein 08:00→11:30-Paar mit angezeigten 22:35 h).

**Jetzt:** Beim „☁ Speichern" wird die Dauer **jedes** Stops neu berechnet als
`Stop − zugehöriger Start`, über sequentielles Pairing pro Person und Typ (erster Start ↔
erster Stop, zweiter ↔ zweiter usw.). Auto-Stops werden gleich behandelt; ihre
`auto`/`autoReason`-Markierungen bleiben erhalten. `dauer_ms` ist damit ein **abgeleiteter
Wert**, der nie mehr den Zeitstempeln widersprechen kann.

> Nebeneffekt: Bereits vorhandene falsche Dauern in einer Datei werden automatisch
> korrigiert, sobald die Datei das nächste Mal im Editor gespeichert wird.

### 2) Striktes Plausibilitäts-Gate beim Speichern

Vor dem Speichern prüft der Editor die Struktur. **Blockiert** wird das Speichern bei:

| Problem | Bedeutung |
|---|---|
| offener Start | Start ohne zugehörigen Stop |
| Stop ohne Start | „Orphan"-Stop |
| Doppel-Start | zweiter Start, bevor der erste gestoppt wurde |

Bei einem Problem springt der Editor in den **Validierungs-Tab** und zeigt einen Hinweis —
es wird **nichts** in die Cloud geschrieben, bis der Stand sauber ist. Das passt zum
Workflow „abends editieren, wenn alle Stempelzeiten erledigt sind".

**Nur Hinweise (blockieren nicht):** „verdächtig kurze Dauer" (< 15 min) und
„Auto-Stop prüfen" — damit lassen sich legitime kurze Dienste weiterhin speichern.

## Service Worker

`CACHE_NAME` wird automatisch aus `APP_VERSION` abgeleitet: `lgc-shell-v1.4.1a`. Beim
nächsten Laden aktualisiert sich die PWA.

## Update / Migration

- Keine Konfigurationsänderung nötig.
- Die Korrektur greift im **Editor** beim Speichern. Tablet/Haupt-App ändern sich nicht.

## Bekannte Einschränkungen

- Falsche Dauern in alten Dateien werden erst beim nächsten Editor-Speichern der
  jeweiligen Datei korrigiert (kein automatischer Massendurchlauf).
- Eine bewusst manuell gesetzte, von `Stop − Start` abweichende Dauer wird beim Speichern
  überschrieben — beabsichtigt, damit Dauern nie den Zeiten widersprechen.
