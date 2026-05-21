# Release Notes – LifeguardClock v1.2.5

## Hotfix: 0,0h auch ohne Hinweis bei Cloud-Server-Fehler

---

## Überblick

In v1.2.3/1.2.4 war ein Folge-Problem versteckt: Wenn der Nextcloud-Server
einzelne PIF-Requests mit HTTP 503 (oder anderem 5xx) ablehnt — was momentan
sichtbar auch im Editor und Dashboard als „PROPFIND HTTP 503" auftritt — wurde
das in `loadYearlyHoursFromCloud` wie ein leeres PIF (404) behandelt:

- Spinner verschwindet
- Keine Daten → alle Typen auf 0,0h
- **Kein Hinweis-Toast**, weil keine Exception ausgelöst wurde

---

## Fix

`loadYearlyHoursFromCloud` unterscheidet jetzt explizit:

| HTTP-Antwort | Bedeutung | Verhalten |
|---|---|---|
| 2xx mit `entries` | Daten | aufsummieren |
| 2xx leer / 404 | Kein PIF für diesen Monat | überspringen, weiter |
| **5xx** | **Server-Fehler** | **wirft** Exception |
| Netzwerk-Exception | nicht erreichbar | wirft Exception |

Wenn keine einzige Anfrage eine brauchbare 2xx/404-Antwort liefert, oder wenn
zwar einige 404s aber auch mindestens ein 5xx vorkam und im Ergebnis 0 entries
übrig sind, wird eine Exception geworfen. Der bestehende Catch-Block in
`showMyHours` fängt sie ab, fällt auf die lokalen Daten zurück und zeigt
einen aussagekräftigen Toast (z.B. „Cloud-Server-Fehler (HTTP 5xx) – lokale
Daten werden angezeigt").

---

## Tests

Zwei neue Test-Fälle in `tests/test_LifeguardClock.html`:
- „wirft bei HTTP 503 Server-Fehler (alle Monate)"
- „wirft wenn alle Monate leer + ein 5xx vorkam"

Insgesamt 6 Test-Fälle für `loadYearlyHoursFromCloud`.

---

## Hinweis zum Editor/Dashboard PROPFIND HTTP 503

Der ursprüngliche 503-Fehler stammt vom Nextcloud-Server selbst — entweder
temporäre Überlast oder kurzfristige Wartung. Dieser Fix sorgt nur dafür, dass
LifeguardClock auf der Stempelapp das Problem korrekt meldet, statt 0,0h ohne
Erklärung anzuzeigen. Der Server-seitige 503-Trigger sollte separat geprüft
werden (Nextcloud-Logs, Load, Storage).

---

## Service Worker

- `CACHE_NAME` auf `lgc-shell-v30` erhöht.

## Version

- `APP_VERSION = '1.2.5'`
