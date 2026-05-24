# Release Notes – LifeguardClock v1.3.2

## Editor-Validierung: False-Positives bei Auto-Stops behoben

---

## Überblick

Hotfix auf v1.3.1. Die Validierung im Editor („☁ Alle prüfen") hat Sessions
fälschlich als „Vergessen auszustempeln" oder „Doppelt eingestempelt" gemeldet,
obwohl in der Tabellen-Ansicht alle Stempel sauber gepaart waren. Auslöser war
ein zu aggressiver Filter, der alle Einträge mit `auto: true` vor der Validierung
verworfen hat — inklusive der legitimen Auto-Stops, die Sessions bei
Zeitfenster-Ende oder mutex-Konflikt automatisch beenden.

---

## Was geändert wurde

- **`editor-app.js – fetchAndValidate()`**: Der Filter `filter(e => !e?.auto)`
  vor `normalizeLogEntries` wurde entfernt. Auto-Einträge werden jetzt
  mitgewertet, da sie echte Zeitpunkte repräsentieren und die Pair-Validierung
  korrekt schließen.
- **Service Worker**: `CACHE_NAME` auf `lgc-shell-v38` erhöht.
- **`APP_VERSION = '1.3.2'`**.

---

## Auswirkung auf Reports im Validierungs-Panel

Sessions, die per Auto-Stop beendet wurden (z.B. Sani-Dienst läuft bis
Zeitfenster-Ende 19:30 Uhr), werden jetzt korrekt als geschlossen gewertet.
Dadurch verschwinden bisher fälschlich gemeldete `open-start`- und
`double-start`-Issues.

Echte Issues (manuell gestempelter Start ohne Stop, zwei manuelle Starts
hintereinander ohne Stop) werden weiterhin korrekt erkannt.

---

## Datenmigration

**Keine.** Reine Client-Änderung an der Validierungs-Logik.

---

## Restrisiken

- Wenn ein Auto-Stop fehlerhaft erzeugt wurde (z.B. doppelt), wird das jetzt
  vom Editor als doppelter Stop sichtbar — bisher war es unsichtbar. Sollte
  äußerst selten sein, kein Datenverlust.
- Die übrigen Save-Pfade ohne Timeout (`savePifHrefs`, `_saveEntriesToCloudPif`,
  `runMonthCleanupCloud`) bleiben unverändert — werden mit v1.4 gehärtet.
