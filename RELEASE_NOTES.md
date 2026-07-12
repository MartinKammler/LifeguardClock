# Release Notes – LifeguardClock v1.5.0

## Admin ist jetzt eine installierbare PWA

---

Mit diesem Release ist auch die **Benutzer-/Typen-/Cloud-Verwaltung** (`admin.html`) als
Progressive Web App installierbar. Damit sind nun **alle vier Programmteile** – Stempeluhr,
Dashboard, Editor und Admin – als eigenes App-Icon nutzbar. Keine Konfigurationsänderung nötig.

## Was neu ist

### Admin als PWA

Die Admin-Oberfläche lässt sich – wie die anderen drei Teile – über „Zum Startbildschirm
hinzufügen" als eigenständiges App-Icon installieren und startet dann im Vollbild ohne
Browser-Leiste.

- Neues Manifest **`manifest-admin.json`** (`start_url: ./admin.html`, `display: fullscreen`,
  Icon `Logo.png`).
- **Manifest-Verknüpfung** und `theme-color` im Head von `admin.html`.
- **Service-Worker-Registrierung** in `admin-app.js` – Admin wird damit offline-cachebar.
- `admin.html` und `admin-app.js` waren bereits Teil der Service-Worker-App-Shell; ergänzt
  wurde `manifest-admin.json`.

### Bewusste Abweichung: kein Auto-Reload für Admin

Stempeluhr, Dashboard und Editor laden bei einem installierten App-Update automatisch neu.
**Admin nicht** – ein automatischer Reload würde laufende Formulareingaben (Nutzer, Typen,
Cloud-Zugang) verwerfen. Bei einem Update erscheint stattdessen ein anklickbares
Hinweis-Banner; das Neuladen bleibt manuell.

## Service Worker

`CACHE_NAME` wird automatisch aus `APP_VERSION` abgeleitet: **`lgc-shell-v1.5.0`**. Beim
nächsten Laden aktualisiert sich die PWA (ggf. zweimal neu laden, bis der neue Service
Worker greift).

## Update / Migration

- Keine Konfigurationsänderung nötig.
- Betrifft **Admin** (neue PWA-Fähigkeit); die anderen drei Teile sind unverändert.
- Bestehende Admin-Installationen ziehen `manifest-admin.json` beim nächsten
  Service-Worker-Update automatisch nach.

## Bekannte Einschränkungen

- Admin nutzt vorerst dasselbe Icon (`Logo.png`) wie die Stempeluhr – kein eigenes
  Admin-Logo.
- Der Update-Hinweis in Admin ist ein manueller Reload-Hinweis (Design-Entscheidung zum
  Schutz unsicherer Formulareingaben), kein automatischer Neustart.
