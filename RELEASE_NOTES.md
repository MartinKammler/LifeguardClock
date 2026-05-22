# Release Notes – LifeguardClock v1.2.6

## PIF-Schreibvorgänge konfliktfest (ETag/If-Match)

---

## Überblick

Bislang konnten gleichzeitige Schreibzugriffe auf dieselbe PIF-Datei
(`lgc_pif_<userId>_<month>.json`) durch mehrere Geräte zu Datenverlust führen:
Zwei Tablets, die zwischen GET und PUT desselben Files nicht abgestimmt schreiben,
überschrieben sich gegenseitig — der zweite Schreiber gewinnt, die Stempel des
ersten sind weg.

Ab v1.2.6 nutzen alle PIF-Schreibvorgänge WebDAV-ETags und schützen sich gegen
parallele Schreiber. Bei Konflikt wird je nach Aufrufstelle automatisch neu
gemerged und wiederholt, oder die Operation sauber abgebrochen.

---

## Änderungen im Detail

### Standard-Stempel-Sync (`pushUserPif`)

Nach jedem Stempel pusht die App den aktuellen Monat als PIF in die Cloud.
Dieser Pfad nutzt jetzt:

- GET der PIF mit Erfassung der ETag
- PUT mit `If-Match: <etag>` (bei existierender Datei) bzw.
  `If-None-Match: *` (bei neuer Datei)
- Bei HTTP 412 (anderes Gerät hat zwischen GET und PUT geschrieben): erneut lesen,
  erneut mergen, erneut schreiben — bis zu 3 Versuche
- Erst danach Fehler-Toast und nächster regulärer Sync

### Editor-Eintrag in fremde PIF (`_saveEntriesToCloudPif`)

Wenn im Editor ein Eintrag für eine andere Person oder einen anderen Monat
geschrieben wird, läuft das jetzt über denselben geschützten Pfad. Zusätzlich:
neue Einträge mit bereits in der Cloud vorhandener ID werden nicht doppelt
geschrieben (schützt vor versehentlichem Doppelklick).

### Monatsbereinigung (`runMonthCleanupCloud`)

Die Bereinigung liest beim Start alle PIFs (mit ETags) und berechnet die
Änderungen in einem Schritt. Die Schreibphase ist jetzt **sequentiell** statt
parallel — und bricht beim ersten Konflikt sofort ab:

> Toast: „Bereinigung abgebrochen — anderes Gerät hat parallel geschrieben.
> Bitte erneut versuchen."

Begründung: Der Cleanup ist eine geplante Operation auf einem vermeintlich
stabilen Stand. Wenn währenddessen ein neuer Stempel reinkommt, ist es besser
abzubrechen als den frischen Stempel zu überschreiben. (Eine vollständige
Transaktionalität mit Backup-Rollback folgt in einem späteren Release.)

### Sichtbarer Lese-Fehler bei `pushUserPif`

Bisher wurde ein 5xx beim PIF-Read still verschluckt und der PUT lief weiter —
mit nur lokalen Einträgen. Bei transientem Server-Problem konnten so bereits
in der Cloud gespeicherte Einträge verloren gehen. Jetzt: Fehler wird über
den bestehenden `addCloudErr`-Pfad protokolliert, der Schreibvorgang bricht ab.

### Kompaktes JSON in der Cloud

PIF-Dateien werden ohne Pretty-Print geschrieben — leicht kleinere Dateien,
gleiche Lesbarkeit über JSON-Viewer.

---

## Neue Tests

In `tests/test_LifeguardClock.html` Suite `davPutJsonWithEtag + pifPutWithMerge`:

- Erfolg beim ersten Versuch (sendet `If-Match`)
- Neue Datei (404 beim Read, PUT mit `If-None-Match: *`)
- 412 + Retry erfolgreich
- 412 nach allen Retries → Exception
- `maxRetries: 1` → 412 wirft sofort
- Server ohne ETag-Header → Fallback auf `If-None-Match: *`
- 5xx beim PUT → Exception mit HTTP-Status
- Low-Level `davPutJsonWithEtag`: Erfolg + 412-Fall

9 Tests insgesamt.

---

## Service Worker

- `CACHE_NAME` auf `lgc-shell-v31` erhöht.

## Version

- `APP_VERSION = '1.2.6'`
