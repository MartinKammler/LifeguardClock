# Release Notes – LifeguardClock v1.2.1

## Sicherere Validierung & bessere Offline-Unterstützung

---

## Überblick

Dieses Release behebt vier Schwachstellen, die durch den Code-Review von v1.2.0 identifiziert wurden:
automatisches Löschen von PIF-Einträgen ohne Bestätigung, fehlendes Feedback beim
Mehrpersonen-Stempeln, veraltete Typ-Konfiguration im Dashboard sowie fehlende Offline-Verfügbarkeit
von admin.html, dashboard.html und editor.html.

---

## Änderungen im Detail

### „Alle prüfen" löscht nicht mehr automatisch

`fetchAndValidate()` entfernte bisher Kurzstempel-Paare (< 15 min) und Orphan-Stops
stillschweigend aus allen PIF-Dateien und schrieb die bereinigten Versionen sofort zurück in
die Cloud — ohne dass der User sah, was gelöscht wurde.

Jetzt erscheinen `short-pair`- und `orphan-stop`-Einträge als normale Validation-Cards im
Prüf-Panel. Der User entscheidet pro Karte:
- Zeiten korrigieren und speichern
- Eintrag löschen
- Überspringen

Das verhindert unbeabsichtigte Datenverluste durch den Auto-Cleanup.

### Success-Toast bei Mehrpersonen-Stempelung

Wenn im Editor ein Paar oder ein Einzeleintrag für eine andere Person als die geladene
gespeichert wird (`addPair` / `addSingle` mit `targetUserId !== logData.userId`), erscheint
jetzt eine Bestätigungsmeldung. Vorher gab es nur Fehlermeldungen — bei Erfolg blieb das
Feedback aus, sodass unklar war, ob der Eintrag tatsächlich geschrieben wurde.

### Dashboard liest Typ-Konfiguration frisch aus der Cloud

Das Dashboard verwendet Typ-Labels und -Farben aus `lgc_types.json`. Bisher wurde nur
`localStorage.lgc_type_config` ausgelesen — ein Wert, den LifeguardClock.html beim
Cloud-Sync setzt. Auf Geräten, die die Hauptapp nicht gestartet haben, fehlten Labels
und Farben.

Jetzt holt `_doCloudLoad()` die aktuelle `lgc_types.json` direkt beim Cloud-Laden und
aktualisiert `CFG_TYPE_MAP` in-place — unabhängig vom localStorage-Zustand.

### Service Worker cached alle App-HTML-Dateien

`admin.html`, `dashboard.html` und `editor.html` wurden in `APP_SHELL` aufgenommen.
Bisher war nur `LifeguardClock.html` Teil des Cache-First-Shells — die anderen Seiten
wurden bei Offline-Betrieb nicht zuverlässig bereitgestellt.

---

## Service Worker

- `CACHE_NAME` auf `lgc-shell-v26` erhöht — alle PWA-Clients laden beim nächsten
  Start die neue Version automatisch.

## Version

- `APP_VERSION = '1.2.1'`
