# Release Notes – LifeguardClock v1.3.16

## UI-Cleanups, Editor-Auto-Badge, Doku, Reconciliation-Tests

---

## Was neu ist

### 1) Auto-Stop-Tooltip korrigiert

Der Tooltip am „Auto"-Badge im Stempeluhr-Admin-Log-Viewer hieß
historisch „Automatisch beim Schließen der Seite" — das war seit
Einführung von Max-Dauer, Zeitfenster-Ende und Tageswechsel falsch.
Jetzt: „Automatisch erzeugter Stop".

### 2) Auto-Badge im Editor

`editor.html` zeigt jetzt bei Stop-Einträgen mit `auto: true` ein
oranges „Auto"-Badge. Bei Korrekturen ist sofort erkennbar, welche
Stops automatisch generiert wurden (Max-Dauer, Zeitfenster, Tageswechsel)
und welche manuell.

### 3) Notfallmodus-Hinweis im Stempeluhr-Admin

Der lokale Admin-Modus innerhalb von `LifeguardClock.html` zeigt unter
den Admin-Tabs einen kleinen Hinweis:

> ⚠ Notfallmodus. Korrekturen regulär über den Editor (am Laptop)
> durchführen, nicht hier. Dieser Modus ist nur für Cloud-Einrichtung
> und Notfälle gedacht.

Verhindert Verwirrung wenn das Tablet versehentlich in den Admin gerät.

### 4) Betriebsregeln dokumentiert

`DOKUMENTATION.md` hat einen neuen Abschnitt „Empfohlene Betriebsregeln"
direkt vor Crash-Recovery. Inhalt: Primärgerät vs. Smartphone-Ergänzung,
keine parallelen Aktionen auf zwei Geräten, Korrekturen im Editor,
Admin-Änderungen außerhalb der Stempelzeiten, Bedeutung von `auto: true`.

### 5) Tests für state↔Log-Reconciliation (v1.3.15-Logik)

`tests/test_LifeguardClock.html` enthält eine neue Suite mit 4 Tests:

- Fall A: state=aktiv, Log abgeschlossen → state wird auf false korrigiert
- Fall B: state=nicht aktiv, Log offen → state wird auf true korrigiert
- Fall C: nach Auto-Stop ist Log geschlossen → zweiter Stop wäre blockiert
- Fall D: frischer State nach PIF-Merge → state wird aus Log initialisiert

---

## Kompatibilität

- Keine Format-Änderungen an PIFs, Logs oder Cloud-Dateien.
- `auto`-Feld wird wie bisher als optional behandelt; alte Einträge
  ohne `auto` bleiben unverändert.
- Keine Konfigurationsänderungen erforderlich.

---

## Service Worker

- `CACHE_NAME`: `lgc-shell-v1.3.16` (automatisch aus `APP_VERSION` abgeleitet)
