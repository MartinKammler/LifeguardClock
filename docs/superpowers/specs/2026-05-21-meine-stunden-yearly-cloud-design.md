# Design: „Meine Stunden" – Jahresdaten aus der Cloud

**Datum:** 2026-05-21  
**Feature:** Kumulierte Jahresstunden pro Typ aus Cloud-PIF-Daten

---

## Ziel

Die bestehende „Meine Stunden"-Ansicht liest heute nur den lokalen Log des laufenden Monats (`localStorage.lgc_log_YYYY-MM`). Auf Mehrtablet-Setups fehlen dadurch Stempel von anderen Geräten.

Die Ansicht soll stattdessen alle PIF-Dateien des laufenden Kalenderjahres aus der Cloud laden und die kumulierten Stunden pro Typ anzeigen. Optik und Interaktion bleiben unverändert.

---

## Scope

- Zeitraum: aktuelles Kalenderjahr (1. Januar bis heute)
- Nur eigene Daten (`nutzer === APP_USER`)
- Gleiche Darstellung wie bisher (Typ-Liste mit Stunden, live `●` für offene Session)
- Kein neuer Dateityp, keine Änderung am PIF-Format

---

## Datenfluss

```
showMyHours()
  ├─ overlay sofort öffnen (Spinner)
  ├─ loadYearlyHoursFromCloud()
  │    ├─ CLOUD_BASE_URL vorhanden?
  │    │    ja: fetch lgc_pif_<userId>_YYYY-01.json … lgc_pif_<userId>_YYYY-MM.json (parallel)
  │    │         → computeHoursFromPIFs(allEntries)
  │    │         → live Session aus lokalem Log addieren
  │    │    nein/Fehler: computeHours() (lokal, aktueller Monat) + Fallback-Toast
  │    └─ gibt { [typ]: ms } zurück
  └─ renderMyHours({ [typ]: ms })  ← unverändert
```

---

## Neue / geänderte Funktionen

### `loadYearlyHoursFromCloud()` — neu, async

Lädt alle monatlichen PIF-Dateien des laufenden Jahres parallel:

```
for month in Jan..currentMonth:
  fetch CLOUD_BASE_URL + lgc_pif_<userId>_YYYY-MM.json
```

- Fehlschlagende Einzelmonate werden übersprungen (kein Hard-Fail)
- Gibt alle gesammelten Entries als flaches Array zurück
- Bei komplettem Fehler (kein CLOUD_BASE_URL, Netzwerkfehler, alle Monate fehlgeschlagen): wirf Exception → Fallback in `showMyHours()`

### `computeHoursFromPIFs(entries)` — neu

Nimmt ein flaches Array von PIF-Einträgen, filtert auf `nutzer === APP_USER`, paart Start/Stop nach gleichem `typ` und Tag (analog zur bestehenden Paarungslogik), summiert Dauer je Typ.

Gibt `{ [typ]: ms }` zurück — exakt das Format, das `renderMyHours()` bereits erwartet.

Kein Runden hier — das macht `fmtQuarterH()` wie bisher beim Rendern.

### `showMyHours()` — geändert

```
1. Overlay öffnen
2. Spinner im Overlay anzeigen
3. loadYearlyHoursFromCloud() aufrufen
4. Bei Erfolg: hours = computeHoursFromPIFs(entries)
               live Session (lokaler Log) addieren
               renderMyHours(hours)
5. Bei Fehler:  hours = computeHours()  // lokal
               renderMyHours(hours)
               showToast("Cloud nicht erreichbar – lokale Daten werden angezeigt")
6. Spinner entfernen
```

### `renderMyHours(hours)` — unverändert

Bekommt weiterhin `{ [typ]: ms }`. Keine Änderung nötig.

---

## Live-Session

Die laufende offene Session (`●`) kommt vom lokalen Log — wie bisher. Nach dem Cloud-Load wird der lokale laufende Wert auf das Cloud-Ergebnis aufaddiert, damit der laufende Dienst sichtbar bleibt.

---

## Offline / Fehlerfall

| Situation | Verhalten |
|---|---|
| Kein `CLOUD_BASE_URL` konfiguriert | direkt lokaler Fallback, kein Netzwerkversuch |
| Netzwerkfehler | lokaler Fallback + Toast |
| Einzelner Monat nicht abrufbar | Monat überspringen, restliche Monate normal |
| Alle Monate fehlgeschlagen | lokaler Fallback + Toast |

---

## Nicht im Scope

- Kein Caching der Cloud-Daten in localStorage (kann später ergänzt werden)
- Keine Monatsaufschlüsselung (nur Jahrestotals)
- Keine fremden Nutzer-Daten anzeigen
- Kein neues Dateiformat oder Summary-File
