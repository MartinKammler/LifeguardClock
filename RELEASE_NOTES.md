# Release Notes – LifeguardClock v1.3.9

## Versions-Anzeige im Header + zentrale `version.js`

---

## Was neu ist

**Versions-Anzeige im Header**

Editor, Dashboard und Admin zeigen jetzt klein und dezent hinter dem
Titel die App-Version an:

```
LifeguardClock Editor v1.3.9
LifeguardClock Dashboard v1.3.9
LifeguardClock – Benutzerverwaltung v1.3.9
```

Macht es einfacher, beim Support nachzufragen oder zu prüfen ob ein
Reload notwendig ist.

**`version.js` als zentrale Versionsquelle**

`APP_VERSION` lebt jetzt in `version.js` und wird von allen vier Apps
geladen — vorher war es nur in `lifeguardclock.js` und für Editor /
Dashboard / Admin gar nicht verfügbar.

Bei zukünftigen Releases bumpst du nur noch die `APP_VERSION` in
`version.js` und `CACHE_NAME` in `sw.js`. Die alte Stelle in
`lifeguardclock.js` entfällt.

---

## Was geändert wurde

- Neue Datei: `version.js` (single line: `const APP_VERSION = '1.3.9';`)
- `LifeguardClock.html`, `editor.html`, `dashboard.html`, `admin.html`:
  laden `version.js` vor `config.js`
- `editor.html`, `dashboard.html`, `admin.html`: neuer `<span id="hdr-version">`
  hinter dem Titel
- `editor-app.js`, `dashboard-app.js`, `admin-app.js`: setzen
  `hdr-version` mit `'v' + APP_VERSION`
- `lifeguardclock.js`: `APP_VERSION`-Deklaration entfernt (nimmt jetzt
  die globale aus `version.js`)
- `sw.js`: APP_SHELL um `./version.js` erweitert, `CACHE_NAME →
  lgc-shell-v45`
- `make-release.ps1`: `version.js` ins ZIP

---

## Datenmigration

**Keine.** Reine Code-/UI-Änderung.

---

## Release-Workflow-Änderung

Ab v1.3.9: beim Release **`version.js` bumpen** statt
`lifeguardclock.js`. Sonst alles wie gehabt.
