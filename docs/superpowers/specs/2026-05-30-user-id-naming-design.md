# Design: Konsistente, namensbasierte User-IDs

**Datum:** 2026-05-30
**Status:** Freigegeben (Design), Implementierungsplan ausstehend

## Problem

User-IDs sind im Bestand uneinheitlich vergeben:

- **Vordefinierte Nutzer** (`config.js` → `defaultUsers`) haben handvergebene, lesbare
  Slugs: `manuel_lied`, `carmen_fest`, …
- **Zur Laufzeit angelegte Nutzer** bekommen maschinengenerierte IDs:
  - `admin-app.js:288` → `'u' + crypto.randomUUID()` (z. B. `u33b7561e-c374-417d-a7f3-1bdb9366aa82`)
  - `lifeguardclock.js:3160` → `'u' + Date.now()`

Folgen:

1. **Editor unbrauchbar zur Wiedererkennung.** Der Cloud-Dateiauswähler im Editor
   (`editor-app.js:~357`) zeigt als Label den rohen ID-Teil des PIF-Dateinamens, z. B.
   `2026-05 – u33b7561e-…` statt `2026-05 – Leon Lied`.
2. **Wachsende Inkonsistenz.** Es kommen regelmäßig neue Mitglieder dazu; jedes neu
   angelegte erhält wieder eine kryptische ID.

Aktueller Bestand der „hässlichen" IDs (Stand 2026-05-30): nur **2 von 23** Nutzern —
`u33b7561e-…` (Leon Lied) und `u1773667554725` (Beta Tester, Testaccount).

## Ziel

- Künftig vergeben **alle** Anlage-Pfade namensbasierte Slugs, konsistent zur
  bestehenden Konvention (`vorname_nachname`, lowercase).
- Bestehende Altlast wird einmalig bereinigt.
- Der Editor zeigt Nutzer per Klarname an, robust auch gegen Fremd-IDs.

## Nicht-Ziele (YAGNI)

- Keine nachträgliche Re-Slugifizierung bei Namensänderung (würde PIF-Dateien
  verwaisen lassen).
- Keine Migration der `lgc_config_*`-Dateien — die sind nach **Geräte-ID** benannt,
  nicht nach User-ID, und damit nicht betroffen.
- Kein neues geteiltes JS-Modul über alle HTML-Einstiegspunkte hinweg (siehe
  Abschnitt „Slug-Helfer: Duplizierung statt Modul").

## Lösung

### 1. Slug-Generierung (Kernlogik)

Eine reine Funktion `slugify(name)`:

1. `trim()`, `toLowerCase()`
2. Umlaute/ß explizit: `ä→ae`, `ö→oe`, `ü→ue`, `ß→ss`
3. Übrige Diakritika via Unicode-Normalisierung entfernen
   (`normalize('NFD').replace(/[̀-ͯ]/g, '')`)
4. Alle Zeichen außer `[a-z0-9]` → `_`
5. Mehrfache `_` zusammenfassen, führende/abschließende `_` entfernen
6. **Fallback:** ergibt sich ein leerer Slug (Name nur aus Sonderzeichen), wird die
   bisherige UUID-/Timestamp-Variante verwendet.

**Kollisionsbehandlung:** `genUserId(name, takenIds)` baut auf `slugify` auf und prüft
gegen die Menge belegter IDs. „Belegt" = bestehende User-IDs **und** getombstonte IDs
(`removedIds`), damit eine spätere Neuanlage keine alte, gelöschte ID wiederverwendet.
Bei Kollision wird `_2`, `_3`, … angehängt, bis der Slug frei ist.

**Korrektheitsanker:** Der Algorithmus reproduziert die bestehenden Slugs exakt —
`Bärbel Petermann → baerbel_petermann`, `Anja Schönfeld → anja_schoenfeld`,
`Manuel Lied → manuel_lied`. Damit ist kein Bruch mit der bestehenden Konvention möglich.

### 2. Künftige Nutzeranlage

Beide Anlage-Pfade vergeben die ID über die neue Logik:

- `admin-app.js`: `genId()` → `genId(name)`; intern `genUserId(name, takenIds)`.
  `takenIds` = IDs aus `users` ∪ `removedIds`.
- `lifeguardclock.js:3160`: `id: 'u' + Date.now()` → `id: genUserId(name, takenIds)`
  mit `takenIds` = IDs aus `USERS` ∪ `CONFIG.removedUsers`.

**Stabilitätsregel:** Die ID wird **einmalig bei der Anlage** vergeben. Der bestehende
Edit-Pfad (Namensänderung) ändert die ID **nicht** — bestätigt durch
`lifeguardclock.js:3164 ff.` und `admin-app.js` (Edit ändert nur Name/PIN/Permissions).

### 3. Editor-Anzeige-Fix

Im Cloud-Dateiauswähler (`editor-app.js`, Aufbau der `<option>`-Labels, ~Zeile 354–358)
wird der extrahierte ID-Teil (`m[1]`) über `loadKnownUsers()` (liest `lgc_users`) zum
Klarnamen aufgelöst:

- Treffer: Label `${month} – ${name}` (z. B. `2026-05 – Leon Lied`)
- Kein Treffer (Fremd-/Alt-ID): Label fällt auf die ID zurück (`${month} – ${id}`)

Der `value` (href) der Option bleibt unverändert — nur das angezeigte Label ändert sich.

### 4. Einmal-Migration (direkt im WebDAV, außerhalb des Releases)

Wird per WebDAV-Skript ausgeführt, nicht über die App.

**Leon Lied:**
1. `lgc_users.json`: Eintrag `id: u33b7561e-… → leon_lied` (Name/PIN/Permissions bleiben).
2. Alte ID `u33b7561e-…` als Tombstone in `removedIds` **und** `removedUsers`
   (`{id, name:'Leon Lied', deletedAt, deletedBy:'migration'}`), damit Geräte die
   verwaiste Alt-ID beim nächsten Sync verwerfen.
3. PIF kopieren: Inhalt von `lgc_pif_u33b7561e-…_2026-05.json` lesen, `userId`-Feld auf
   `leon_lied` setzen (`userName` bleibt `Leon Lied`), als
   `lgc_pif_leon_lied_2026-05.json` per PUT ablegen.
4. Alte PIF-Datei `lgc_pif_u33b7561e-…_2026-05.json` löschen.

**Beta Tester (komplett löschen):**
1. `lgc_users.json`: Eintrag `u1773667554725` aus `users` entfernen.
2. Tombstone in `removedIds`/`removedUsers` ergänzen.
3. PIF `lgc_pif_u1773667554725_2026-05.json` löschen.

Vor der Migration wird `lgc_users.json` als Backup heruntergeladen. Reihenfolge je
Datei: neue Datei schreiben/prüfen → erst dann alte löschen (kein Datenverlust-Fenster).

### 5. Tests

- `tests/test_admin.html`: bestehende `genId`-Suite wird zur `slugify`/`genUserId`-Suite:
  - Umlaute/ß (`Bärbel Petermann → baerbel_petermann`)
  - Diakritika-Entfernung
  - Kollision → `_2`/`_3`
  - Kollision auch gegen `removedIds`
  - Sonderzeichen-Bereinigung & Mehrfach-`_`
  - leerer Slug → UUID-Fallback
  - Stabilität: Edit-Pfad ändert ID nicht
- `npm test` muss vor Release grün sein.

### 6. Release

Die Code-Änderungen (Abschnitte 1–3, 5) laufen über den normalen Release-Weg inkl.
`sw.js`-Versionsbump (auch in `test_sw.html`), Changelog/Release-Notes. Die Migration
(Abschnitt 4) erfolgt separat direkt im WebDAV.

## Slug-Helfer: Duplizierung statt geteiltem Modul

`admin.html`, `LifeguardClock.html` und `editor.html` laden je eigene JS-Dateien ohne
gemeinsames Modul. Ein neues, über alle drei HTML-Einstiegspunkte geladenes Shared-Modul
einzuführen wäre ein größerer struktureller Eingriff (entgegen „konservativ vor Release").

Entscheidung: `slugify`/`genUserId` werden als **kleine, identische, reine Funktion** in
den beiden Anlage-Dateien (`admin-app.js`, `lifeguardclock.js`) implementiert und durch
denselben Testdatensatz abgesichert. `editor-app.js` braucht nur die Anzeige-Auflösung
(Abschnitt 3), keine Slug-Erzeugung.

## Betroffene Dateien

| Datei | Änderung |
|---|---|
| `admin-app.js` | `slugify`/`genUserId`, `genId(name)` |
| `lifeguardclock.js` | `slugify`/`genUserId`, Anlage-Pfad Zeile ~3160 |
| `editor-app.js` | Cloud-Label-Auflösung ID→Klarname |
| `tests/test_admin.html` | `slugify`/`genUserId`-Tests |
| `sw.js`, `tests/test_sw.html` | Versionsbump (Release) |
| WebDAV (`lgc_users.json`, 2× PIF) | Einmal-Migration (kein Repo) |

## Risiken / offene Punkte

- **Geräte-Konvergenz nach Rename:** Geräte, die Leon unter der Alt-ID gesynct haben,
  verwerfen sie über den Tombstone (`mergeCloudUsers`). Leons lokaler `lgc_state` unter
  der Alt-ID bleibt als toter Eintrag zurück — harmlos, da keine offene Session.
- **Doppelte Namen** ergeben `_2`-Suffixe; das ist die akzeptierte, dokumentierte
  Auflösung (IDs bleiben dadurch trotzdem stabil und kollisionsfrei).
- Stray-Datei `lgc_pif_martin_kammler_2026-05_tmp.json` im WebDAV ist nicht Teil dieses
  Vorhabens (separat aufzuräumen).
