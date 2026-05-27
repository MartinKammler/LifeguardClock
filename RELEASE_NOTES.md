# Release Notes – LifeguardClock v1.3.14

## Event-Sync-Härtung (Follow-up zu v1.3.13)

---

## Was neu ist

v1.3.13 hat den stündlichen Event-Sync eingeführt. In der Praxis zeigten
sich zwei Folgeprobleme, die dieses Release behebt.

### 1) Dashboard rendert nach Event-Sync neu

Bisher hat `silentConfigCheck` nach dem Setzen von `ACTIVE_EVENT` nur
das Header-Badge (`📅`) aktualisiert. Ein eingeloggter Nutzer im Dashboard
sah weiter den alten Stempel-Button — disabled mit dem alten Zeitfenster
im Notice-Text. Selbst wenn das Event jetzt erlaubt hätte, hätte der
Button die UI-Interaktion blockiert.

Jetzt wird `syncDashboard()` aufgerufen, sobald sich `ACTIVE_EVENT` durch
einen Sync verändert hat. Buttons werden enabled/disabled neu berechnet,
Notice-Texte spiegeln das aktuelle Zeitfenster.

### 2) Tageswechsel triggert Event-Reload

`checkDayBoundary` (alle 30 s) erkannte zwar den 4-Uhr-Tageswechsel und
schloss offene Sitzungen, lud aber keine Events neu. Folge: Wenn der
letzte Cloud-Sync vor 04:00 lief (z. B. 03:30), griff das neue
Tagesdatum erst beim nächsten stündlichen Sync — Verzögerung bis zu 60 min.

`checkDayBoundary` ruft jetzt am Ende `silentConfigCheck()` auf
(fire-and-forget). Damit kennt das Tablet ein Tages-Event ab der ersten
Sekunde des neuen Tages.

---

## Technische Details

| Datei | Änderung |
|---|---|
| `lifeguardclock.js` | `silentConfigCheck` setzt `prev`, vergleicht via JSON.stringify und ruft `syncDashboard()` bei Diff (wenn `currentUser`) |
| `lifeguardclock.js` | `checkDayBoundary` ruft am Ende `silentConfigCheck()` |

---

## Service Worker

- `CACHE_NAME`: `lgc-shell-v1.3.14` (automatisch aus `APP_VERSION` abgeleitet)

## Migration / Update-Hinweise

Keine Konfigurationsänderungen erforderlich.
