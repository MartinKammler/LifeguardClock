# Release Notes – LifeguardClock v1.3.4

## Editor und Dashboard als eigenständige PWAs installierbar

---

## Überblick

Erweiterung auf v1.3.3. Bisher war nur die LifeguardClock-Haupt-App als
Progressive Web App auf dem Smartphone installierbar. Mit v1.3.4 können
jetzt auch der Editor und das Dashboard als eigenständige, fullscreen
laufende Apps zum Homescreen hinzugefügt werden — mit eigenen Icons und
eigenem App-Eintrag.

---

## Was neu ist

| Datei | Inhalt |
|---|---|
| `manifest-editor.json` | Eigenes Web-Manifest für `editor.html` (display: fullscreen, eigenes Icon) |
| `manifest-dashboard.json` | Eigenes Web-Manifest für `dashboard.html` |
| `Logo-Editor.png` | 1024×1024 Editor-Icon |
| `Logo-Dashboard.png` | 1024×1024 Dashboard-Icon |
| `editor.html` | bindet `manifest-editor.json` ein + setzt favicon |
| `dashboard.html` | bindet `manifest-dashboard.json` ein + setzt favicon |
| `editor-app.js` | registriert Service Worker beim Laden |
| `dashboard-app.js` | registriert Service Worker beim Laden |

**Service Worker:** `CACHE_NAME → lgc-shell-v40`, APP_SHELL um die zwei
neuen Manifests + zwei neuen Icons erweitert.
**`APP_VERSION → 1.3.4`**.

---

## Installation auf dem Smartphone

1. Smartphone-Browser (Chrome / Edge / Safari) öffnen.
2. Editor- oder Dashboard-URL aufrufen (z.B. `https://…/editor.html`).
3. Menü → „Zum Startbildschirm hinzufügen" (Android) bzw. Teilen-Icon →
   „Zum Home-Bildschirm" (iOS).
4. App-Icon erscheint auf dem Homescreen. Tap → öffnet fullscreen,
   unabhängig von Browser und anderen Tabs.

LifeguardClock, Editor und Dashboard sind danach drei separate Apps auf
dem Homescreen, jede mit eigenem Icon und eigenem Fenster.

---

## Datenmigration

**Keine.** Reine Erweiterung. Bestehende LifeguardClock-PWA-Installationen
bleiben unverändert. Beim nächsten Reload räumt der Service Worker den
alten Cache (`v39`) auf und lädt die neuen Manifests und Icons.

---

## Restrisiken

- Wenn ein Nutzer den Editor erstmals direkt aufruft (statt über die
  LifeguardClock-App), wird der Service Worker erst beim ersten Besuch
  registriert. Die PWA-Installation funktioniert daher erst beim zweiten
  Aufruf (Browser-Cache benötigt eine Aktivierung).
- Auf iOS Safari ist das Installations-Verhalten weniger automatisch als
  in Chrome — der „Zum Home-Bildschirm"-Button muss manuell aus dem
  Teilen-Menü gewählt werden.
