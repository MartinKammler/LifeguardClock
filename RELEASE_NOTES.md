# Release Notes – LifeguardClock v1.3.13

## Stündlicher Event-Sync (Bugfix)

---

## Was neu ist

### Sonderevents werden jetzt stündlich nachgeladen

**Problem:** `silentConfigCheck` — die Funktion, die `lgc_events.json` aus der
Cloud lädt — wurde bisher nur einmal beim App-Start aufgerufen. Wenn der Admin
ein Sonderevent anlegt, während die Stempeluhr auf dem Tablet bereits läuft,
erfuhr die App davon nichts. Das Tablet arbeitete mit `ACTIVE_EVENT = null` und
verwendete damit die Default-Zeitfenster statt der Event-Übersteuerung. Konnte
das Event ein Zeitfenster weiten, das der Default nicht abdeckt, war
Einstempeln in diesem Zeitraum nicht möglich.

**Fix:** Ein `setInterval` ruft `silentConfigCheck` jetzt einmal pro Stunde im
Hintergrund auf (`lifeguardclock.js`). Damit werden Events, Typen und das
Deploy-Signal regelmäßig ohne Tablet-Neustart aktualisiert.

---

## Technische Details

| Datei | Änderung |
|---|---|
| `lifeguardclock.js` | `setInterval(() => silentConfigCheck(), 60 * 60 * 1000)` nach dem Startup-Timeout |

---

## Service Worker

- `CACHE_NAME`: `lgc-shell-v1.3.13` (automatisch aus `APP_VERSION` abgeleitet)

## Migration / Update-Hinweise

Keine Konfigurationsänderungen erforderlich.
