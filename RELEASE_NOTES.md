# Release Notes – LifeguardClock v1.5.2

## Editor: Anwesenheit wird erweitert statt verdoppelt + Button „Verlängern"

---

Kleines Release mit einer spürbaren Verbesserung im Editor und einer Umbenennung in der
Stempeluhr. Keine Konfigurationsänderung nötig, keine Datenmigration.

## Was neu ist

### 1. Editor: bestehende Anwesenheit wird ausgedehnt

Trägt man im Editor ein Dienst-Paar nach (Wachdienst oder Sanitätsdienst), ergänzt der
Editor automatisch die zugehörige Anwesenheit. Bisher galt dabei streng „vorhanden oder
nicht": War eine Anwesenheit da, die das Dienstfenster nur **teilweise** abdeckte, legte
der Editor ein **zweites** Anwesenheits-Paar an — die Person war danach doppelt anwesend,
und die Stundenauswertung zählte den überlappenden Teil zweimal.

Jetzt wird die vorhandene Anwesenheit stattdessen **auf das Dienstfenster ausgedehnt**:

| Ausgangslage | Nachgetragener Dienst | Ergebnis |
|---|---|---|
| Keine Anwesenheit | 14:00–16:00 | Neues Anwesenheits-Paar 14:00–16:00 → Toast „Anwesenheit automatisch ergänzt" |
| Anwesenheit 14:30–15:30 | 14:00–16:00 | Bestehender Block wird auf 14:00–16:00 gezogen → Toast „Bestehende Anwesenheit erweitert" |
| Anwesenheit 13:00–17:00 | 14:00–16:00 | Unverändert (bereits abgedeckt) |
| Anwesenheit offen ab 14:00 | 14:00–16:00 | Start ggf. vorgezogen, **kein** Stop ergänzt — die Person gilt weiter als anwesend |

Die `dauer_ms` des angepassten Blocks wird mitgeführt. Mehrere überlappende Blöcke werden
nicht zusammengelegt, es werden nur die äußeren Ränder auf das Dienstfenster gezogen.

### 2. Editor: Prüfung gegen die richtige Datei

Beim Nachtragen in einen **fremden PIF** (andere Person) oder einen **anderen Monat** prüfte
der Editor die Anwesenheits-Abdeckung gegen die gerade geladene Datei — die aber zu einem
anderen Nutzer bzw. Monat gehört. Ergebnis war dort systematisch „keine Anwesenheit
vorhanden", also ein zusätzliches Anwesenheits-Paar, selbst wenn im Ziel-PIF längst eines
stand. Die Prüfung läuft jetzt gegen den frisch aus der Cloud geholten **Ziel-PIF**, also
gegen die Daten, in denen der Eintrag tatsächlich landet.

### 3. Stempeluhr: Button heißt wieder „Verlängern"

Der Button einer laufenden Session mit Zeitlimit (Wachdienst 2 h, Sanitätsdienst 6 h) heißt
statt „Neue Schicht" wieder **„Verlängern"** — kürzer und im Betrieb eindeutiger. Das
Verhalten ist unverändert: Stop + sofortiger Start zum selben Zeitstempel (beide mit
`extend: true`, in der Auswertung eine durchgehende Laufzeit), Timer startet neu, ein
gesetzter Cooldown wird zurückgesetzt.

## Tests

Neue Suite im Editor zur Anwesenheits-Abdeckung: Blockbildung (inkl. Doppel-Start und
verwaistem Stop), Rand-Erweiterung links und rechts, offener Block ohne Stop,
`dauer_ms`-Nachführung sowie Nicht-Dienst-Typen ohne Autoergänzung. Alle Suiten grün
(856 Tests, davon 288 im Editor).

## Service Worker

`CACHE_NAME` wird automatisch aus `APP_VERSION` abgeleitet: **`lgc-shell-v1.5.2`**. Beim
nächsten Laden aktualisiert sich die PWA (ggf. zweimal neu laden, bis der neue Service
Worker greift).

## Update / Migration

- Keine Konfigurationsänderung nötig.
- Keine Datenmigration: Die neue Logik greift beim **Nachtragen neuer** Dienst-Paare.
- Betrifft **Editor** und **Stempeluhr**; Dashboard und Admin-Verwaltung sind unverändert.

## Bekannte Einschränkungen

- Bereits entstandene doppelte Anwesenheits-Blöcke aus früheren Versionen werden **nicht**
  automatisch bereinigt — bei Bedarf im Editor prüfen und zusammenführen.
- Überlappende Anwesenheits-Blöcke werden weiterhin nicht verschmolzen; erweitert werden
  nur die äußeren Ränder des überlappenden Bereichs.
