# Release Notes – LifeguardClock v1.2.0

## Multi-Person-Editor: PIF-Routing & Browser-Cache-Fix

---

## Überblick

Dieses Release behebt zwei kritische Fehler, die in Kombination dazu führten, dass
Mehrpersonen-Stempel im Editor entweder in der falschen PIF-Datei landeten oder
gar nicht angezeigt wurden, weil der Browser veraltete (oft leere) Cloud-Antworten
aus dem HTTP-Cache lieferte.

Zusätzlich wurde die Editor-Mappinglogik zwischen Display-Namen
(`Martin Kammler`) und PIF-User-IDs (`martin_kammler`) auf die kanonische
`lgc_users.json` umgestellt.

---

## Änderungen im Detail

### Multi-Person-Stempelung schreibt jetzt in die richtige PIF-Datei

Im Editor (`editor-app.js`) gilt: Wenn man im Add-Modal eine andere Person als die
geladene anhakt, geht der Eintrag direkt in **deren** PIF-Datei. Vorher landete
durch einen User-ID-Mismatch jeder Eintrag in einer separaten Datei mit
Display-Name im Pfad (z. B. `lgc_pif_Martin Kammler_2026-05.json`).

Die Helfer-Funktion `nutzerToUserId(name)` mapped jetzt zuverlässig:
- 1. Versuch: `localStorage.lgc_users` (synchronisiert mit `lgc_users.json` in der Cloud)
- 2. Versuch: `CONFIG.defaultUsers`
- Fallback: deterministische Transformation `lowercase + Umlautkonversion + Spaces→_`

`addPair` und `addSingle` vergleichen jetzt `nutzerToUserId(nutzer)` mit
`logData.userId` — also dieselbe Format-Ebene.

### Kein veralteter Cache mehr für Cloud-Daten

Alle GET- und PROPFIND-Aufrufe gegen Nextcloud nutzen jetzt `cache: 'no-store'`.
Damit liefert der Browser nie wieder eine eingefrorene alte Version einer
PIF-Datei. Vorher konnte das Dashboard, der Editor oder die Admin-Bereinigung
Daten anzeigen, die nicht mehr dem Server entsprachen — und sie dann beim
Speichern überschreiben.

Betroffen waren:
- `editor-app.js` (6 GETs)
- `dashboard-app.js` (PROPFIND + PIF-GET)
- `admin-app.js` (Typen, Events, Config, Users, PIF-Cleanup; 11 GETs/PROPFINDs)
- `lifeguardclock.js` (PIF-Sync und lgc_users.json; 3 GETs)

### Editor-Tab-Logik beim Datei-Laden

Nach „Alle prüfen" stand der Editor auf dem Validation-Tab. Das nächste geladene
PIF wurde dann zwar in den Speicher geladen, aber das Validation-Panel blieb
sichtbar — der Anwender sah „keine Einträge" im falschen Panel. Jetzt:
- `renderAll()` versteckt das Validation-Panel im Tabellen-/Timeline-Modus
- `loadFromCloud` / `loadFile` / `newFile` setzen `activeTab` zurück auf `table`
  und markieren den Tab-Button aktiv

Außerdem erkennt `loadFile` PIF-Dateien jetzt auch beim Drag-and-Drop korrekt.

### Editor kennt jetzt alle Personen aus `lgc_users.json`

`getKnownPersons()` zieht die Personenliste über `loadKnownUsers()` — bevorzugt
aus `localStorage.lgc_users`. Damit erscheinen im Add-Modal alle in der Cloud
registrierten Personen, nicht nur die in `config.js` deklarierten.
`refreshUsersFromCloud()` aktualisiert den lokalen Cache automatisch beim
Datei-Laden und bei „Alle prüfen".

### Dashboard-Kalender ohne Leertage am Monatsanfang

`cal-spacer` (graue Lücken für Wochentage vor dem Monatsersten) wurde aus
`dashboard.html` und `dashboard-app.js` entfernt — der Monatskalender beginnt
jetzt direkt mit Tag 1.

---

## Tests

- **Suite 18** (`addPair PIF-Routing`): 7 Tests. Realistisches Szenario mit
  lowercase userId und Display-Name nutzer. Verifiziert auch den
  Transformations-Fallback (`Bärbel Pößler` → `baerbel_poessler`).
- **Suite 19** (`addSingle PIF-Routing`): 5 Tests, analog.
- Setup nutzt jetzt `localStorage.lgc_users` (kanonisch) statt `CONFIG.defaultUsers`.

---

## Service Worker

- `CACHE_NAME` auf `lgc-shell-v25` erhöht — alle PWA-Clients laden beim nächsten
  Start die neue Version automatisch.

## Version

- `APP_VERSION = '1.2.0'`
