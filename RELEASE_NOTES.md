# Release Notes – LifeguardClock v1.2.3

## „Meine Stunden" zeigt kumulierte Jahresdaten aus der Cloud

---

## Überblick

Bisher las „Meine Stunden" nur das lokale Log des aktuellen Monats — auf einem
Mehrtablet-Setup fehlten dadurch Stempel, die auf anderen Geräten erfasst wurden.

Ab v1.2.3 werden alle monatlichen PIF-Dateien des laufenden Kalenderjahres aus der
Cloud geladen und die Stunden pro Typ kumuliert angezeigt. Die Ansicht selbst bleibt
unverändert.

---

## Änderungen im Detail

### „Meine Stunden" – Jahresdaten aus der Cloud

Der Button öffnet das Overlay sofort mit einem Lade-Spinner. Im Hintergrund werden
alle `lgc_pif_<userId>_YYYY-MM.json`-Dateien von Januar bis zum aktuellen Monat
parallel aus der Cloud abgerufen.

- Abgeschlossene Start/Stop-Paare aller Monate werden summiert.
- Eine laufende offene Session wird weiterhin live angezeigt (⏱ ●).
- Einzelne Monate ohne Einträge (HTTP 404) werden einfach übersprungen.
- Bei komplettem Netzwerkfehler oder fehlender Cloud-Konfiguration erscheint ein
  Toast und die Ansicht fällt auf die lokalen Daten des aktuellen Monats zurück.

### Keine Änderung an der Oberfläche

Optik, Layout und Formatierung (Viertelstunden-Rundung) bleiben exakt wie bisher.

---

## Service Worker

- `CACHE_NAME` auf `lgc-shell-v28` erhöht.

## Version

- `APP_VERSION = '1.2.3'`
