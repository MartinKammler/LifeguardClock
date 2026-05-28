# Release Notes – LifeguardClock v1.3.17

## Tageswechsel-Auto-Stop: Off-by-1ms in der Tag-Boundary

---

## Was war das Symptom

Das Dashboard meldete beim Laden:

> 1 Stop-Eintrag ohne Start ignoriert – bitte im Editor prüfen.

Der Editor sagte aber: **alles in Ordnung**. Beide hatten Recht — und sie
hatten Unrecht. Das Pair existierte; nur sahen Dashboard und Editor es
auf unterschiedlichen Tagen.

## Was die Ursache war

`checkDayBoundary` schließt um 04:00 alle offenen Sessions mit einem
Auto-Stop. Der Stempel wurde auf **exakt 04:00:00.000** gesetzt.

`entryLogicalDay` (Dashboard) und `todayISO` (Stempeluhr) verwenden
`if (d.getHours() < boundary) → Vortag`. Der Vergleich `<` (statt `<=`)
heißt: ein Zeitstempel um exakt 04:00:00 gehört zum **neuen** Tag.

Damit landete der Auto-Stop im 27.05.-Bucket des Dashboards, der
zugehörige Start (vom 26.05. abends) im 26.05.-Bucket. Pro Tag gruppiert
sah das Dashboard einen Stop ohne Start. Der Editor gruppiert pro
Nutzer+Typ über alle Tage und fand das Pair.

## Was der Fix tut

### Stempeluhr (`lifeguardclock.js`, `checkDayBoundary`)

```js
boundaryTs.setHours(boundary, 0, 0, 0);
boundaryTs.setMilliseconds(boundaryTs.getMilliseconds() - 1);
```

Auto-Stops werden jetzt auf **03:59:59.999** geschrieben. Damit gehören
sie konsistent zum Vortag — derselbe Tag wie der zugehörige Start.

### Dashboard (`dashboard-app.js`, `buildDB`)

Verwaiste Stops mit `dauer_ms > 0` werden nicht mehr verworfen:

- Start-Zeitstempel aus `stopTs - dauer_ms` ableiten.
- Wenn der berechnete Start-Tag ein anderer als der Stop-Tag ist:
  Dauer dem **Tag des Starts** zurechnen.
- Falls `dauer_ms` fehlt oder Start- und Stop-Tag identisch sind:
  weiter als verwaister Stop zählen (bisheriges Verhalten).

Damit werden bestehende Falscheinträge (Auto-Stops genau auf 04:00:00.000,
vor v1.3.17 generiert) rückwirkend korrekt ausgewertet — keine
Datenmigration nötig.

## Verifikation

Gegen das Backup-Verzeichnis `Nextcloud_Backup/LifeguardClock` getestet:

- Vor Fix: 1 verwaister Stop (Robin Kwiet anwesenheit, 2026-05-27 04:00).
- Nach Fix: 0 verwaiste Stops; 10,86 h korrekt am 2026-05-26 zugerechnet.

---

## Service Worker

- `CACHE_NAME`: `lgc-shell-v1.3.17` (automatisch aus `APP_VERSION` abgeleitet)

## Migration / Update-Hinweise

Keine. Bestehende PIFs bleiben unverändert; das Dashboard interpretiert
sie ab v1.3.17 korrekt.
