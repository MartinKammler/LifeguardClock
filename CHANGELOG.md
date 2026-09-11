# Changelog

Alle relevanten Änderungen pro Release. Format orientiert sich an [Keep a Changelog](https://keepachangelog.com/de/).

---

## [1.5.3] – 2026-09-11

### Behoben

- **Service Worker löscht nur noch eigene Caches** (`sw.js`): Der `activate`-Handler
  löschte beim Update alle Caches außer dem aktuellen. Der Cache-Speicher gilt aber je
  Herkunft, nicht je Pfad — und unter `martinkammler.github.io` liegt neben LifeguardClock
  auch LifeguardCount. Ein LifeguardClock-Update entfernte dadurch dessen Offline-Cache.
  Gelöscht wird jetzt nur noch, was mit dem neuen `CACHE_PREFIX` (`lgc-shell-`) beginnt.
  Regressionstest in `tests/test_sw.html` (Suite „Cache-Aufräumen").

### Geändert

- `APP_VERSION` 1.5.3, damit `CACHE_NAME` = `lgc-shell-v1.5.3`.

---

## [1.5.2] – 2026-08-16

### Geändert

- **Editor: Anwesenheit wird erweitert statt verdoppelt** (`editor-app.js`): Wird ein
  Dienst-Paar (Wachdienst/Sanitätsdienst) hinzugefügt, das nur teilweise von einer
  bestehenden Anwesenheit abgedeckt ist, legt der Editor keinen zweiten Anwesenheits-Block
  mehr an, sondern dehnt die vorhandene Anwesenheit auf das Dienstfenster aus (`dauer_ms`
  wird mitgezogen). Die alte Prüfung `_anwesenheitNeeded` (bool) ist der Planungsfunktion
  `planAnwesenheitCoverage` gewichen, die `{ add, update }` liefert. Ein offener
  Anwesenheits-Block (Start ohne Stop) bekommt weiterhin keinen Stop angedichtet.
  Toast unterscheidet jetzt „Anwesenheit automatisch ergänzt" und „Bestehende Anwesenheit
  erweitert".

- **Editor: Anwesenheits-Prüfung gegen die Zieldatei** (`editor-app.js`): Beim Schreiben in
  einen fremden bzw. anderen Monats-PIF prüft `_saveEntriesToCloudPif` die Abdeckung jetzt
  gegen den frisch geholten Ziel-PIF (neuer Parameter `ensureAnw`) statt gegen die im Editor
  geladene Datei. Vorher lieferte die Prüfung dort systematisch „keine Anwesenheit vorhanden",
  weil die geladene Datei zu einem anderen Nutzer/Monat gehört.

- **Stempeluhr: Button „Verlängern" statt „Neue Schicht"** (`lifeguardclock.js`): Der Button
  zum Neustarten einer laufenden Session mit `maxDurationMs` (Wachdienst, Sanitätsdienst)
  heißt wieder „Verlängern" — kürzer und im Betrieb eindeutiger. Verhalten unverändert
  (Stop + Start zum selben Zeitstempel, beide mit `extend: true`, Cooldown-Reset).

### Tests

- `tests/test_editor.html`: Neue Suite zur Anwesenheits-Abdeckung (Blockbildung inkl.
  Doppel-Start/verwaister Stop, Rand-Erweiterung links/rechts, offener Block, `dauer_ms`-
  Nachführung, Nicht-Dienst-Typen). Gesamt 288 Tests grün.

---

## [1.5.1] – 2026-07-22

### Behoben

- **Stempeluhr: volle localStorage-Quota killt den App-Start** (`lifeguardclock.js`):
  Die täglichen lokalen Backups (`lgc_backup_JJJJ-MM-TT`, Voll-Kopien des
  Monatslogs, ~100 KB/Tag in der Saison) wurden nie gelöscht. Nach mehreren
  Wochen war die localStorage-Quota (~10 MB) erreicht; der ungeschützte
  `writeLocalBackup()`-Aufruf im Top-Level warf beim Laden `QuotaExceededError`
  und brach das komplette Script ab, bevor Uhr-Timer und Keypad-Listener
  registriert waren — Uhr fror bei 00:00:00 ein, PIN-Pad reagierte nicht
  (Produktionsausfall Freibad 20.–22.07.). Neu: `pruneOldBackups()` behält nur
  die neuesten 7 Tages-Backups; `writeLocalBackup()` fängt Quota-Fehler ab und
  opfert im Notfall alle Backups statt den App-Start. Fünf neue
  Regressionstests (Retention, Prune-Selektivität, Quota-Resilienz);
  Test-Mock `localStorage` um `key()`/`length` ergänzt.

- **Stempeluhr/Admin: Edit-Modal zeigt Zeitstempel in lokaler Zeit** (`lifeguardclock.js`):
  Das `datetime-local`-Feld im Admin-Tab „Bearbeiten" wurde bisher mit
  `toISOString().slice(0,19)` (UTC) befüllt, der Rückweg beim Speichern interpretiert
  die Eingabe aber als lokale Zeit. Folge: Die Anzeige war um den Zeitzonen-Offset
  verschoben (z. B. 19:00 MESZ → „17:00"), und jede relative Korrektur im Modal
  verschob den Zeitstempel um diesen Offset. Neue Funktion `isoToLocalInput`
  (lokale Komponenten, sekundengenau — analog zum bereits korrekten Editor-Pendant).
  Vier neue Regressionstests inkl. Anzeige→Speichern-Roundtrip.

---

## [1.5.0] – 2026-07-12

### Hinzugefügt

- **Admin ist jetzt eine installierbare PWA** (`admin.html`, `admin-app.js`,
  `manifest-admin.json`): Die Benutzer-/Typen-/Cloud-Verwaltung lässt sich – wie
  Stempeluhr, Dashboard und Editor – als eigenes App-Icon zum Startbildschirm
  hinzufügen und läuft im Vollbild. Neues Manifest `manifest-admin.json`
  (`start_url: ./admin.html`, Icon `Logo.png`), Manifest-Link + `theme-color` im
  Head und eine Service-Worker-Registrierung in `admin-app.js`. `admin.html` und
  `admin-app.js` waren bereits in der Service-Worker-App-Shell; ergänzt wurde
  `manifest-admin.json`. Damit sind alle vier Programmteile PWA-fähig.

### Geändert

- **Service Worker: Admin-Update ohne Auto-Reload** (`admin-app.js`): Anders als
  die anderen drei Apps lädt Admin bei einem App-Update nicht automatisch neu,
  um laufende Formulareingaben (Nutzer, Typen, Cloud-Zugang) nicht zu verwerfen.
  Stattdessen erscheint ein anklickbares Hinweis-Banner; der Reload bleibt manuell.

---

## [1.4.5] – 2026-06-28

### Hinzugefügt

- **Dashboard: Gemeinde-Bericht** (`dashboard.html`, `dashboard-app.js`): Neuer Tab
  „Gemeinde" listet für einen wählbaren Von/Bis-Zeitraum die beteiligten Personen mit
  Wachstunden, Sanitätsstunden und Summe (plus Gesamtzeile) auf — als druckbare Tabelle
  („Als PDF" über den Druckdialog) und CSV-Download. Neue reine Funktionen `gemeindeReport`
  und `fmtHoursDec`.

### Geändert

- **Editor: Tabellenansicht immer chronologisch** (`editor-app.js`): Die Tabelle zeigt die
  Einträge durchgehend aufsteigend nach Stempelzeit (älteste oben) — auch direkt nach dem
  Laden, nicht erst nach der ersten Bearbeitung. Reine Anzeige-Sortierung über die neue
  reine Funktion `sortByTimestamp`; gespeicherte Daten bleiben unverändert.

---

## [1.4.4] – 2026-06-24

### Hinzugefügt

- **Dashboard: Timeline-Tab** (`dashboard.html`, `dashboard-app.js`): Neue Ansicht, die
  für einen navigierbaren Tag alle Personen gleichzeitig als Gantt-Balken auf einer
  Tageszeit-Achse zeigt. Anwesenheit als blasser Hintergrund-Balken, Tätigkeiten als
  kräftige farbige Segmente; Tooltip mit Person · Typ · Uhrzeit · Dauer. Neue reine
  Funktionen `timelineAxis` und `sortPersonsByFirstActivity`; `buildDB` liefert zusätzlich
  `DB.intervals`.

### Behoben

- **Editor: handeditierter Auto-Eintrag wird als bearbeitet markiert** (`editor-app.js`):
  Beim Inline-Bearbeiten eines automatischen Eintrags (`saveEdit`) blieben `auto`/
  `autoReason`/`confirmed` bisher unangetastet — der Eintrag behielt das schlichte
  „Auto"-Badge und tauchte weiter als „Auto-Stop prüfen" in der Validierung auf. Jetzt
  werden bei `auto`-Einträgen `confirmed:true` + `editedAt` gesetzt (`auto`/`autoReason`
  bleiben als Historie), konsistent zum Validierungs-Panel. Badge wird „Auto ✓", der
  Eintrag fällt aus der Auto-Stop-Prüfschleife.

---

## [1.4.3] – 2026-06-21

### Behoben

- **Editor: heute laufende Stempelungen blockieren nicht mehr** (`editor-app.js`):
  Eine am aktuellen logischen Tag (Tagesgrenze `CONFIG.dayBoundaryHour`, Default 4 Uhr)
  noch offene Stempelung ist legitim – die Person ist noch im Dienst. Solche Positionen
  werden weder im „Alle prüfen"-Panel (`buildValidationIssues`) als `open-start`-Issue
  gelistet noch vom Speicher-Gate (`validatePairs`) blockiert. Dadurch lassen sich Vortage
  korrigieren/nachtragen, während heute jemand eingestempelt ist. Offene Positionen von
  Vortagen (vergessenes Ausstempeln) bleiben weiterhin Fehler.

### Geändert

- **Stempeluhr: Zwangspause sichtbar statt verschwundener Button** (`lifeguardclock.js`):
  Nach dem 2h-Auto-Stop eines Typs mit `cooldownMs` (z. B. Wachdienst) bleibt die Kachel
  während der Pflichtpause sichtbar gepinnt und ausgeklappt und zeigt
  „Zwangspause bis HH:MM Uhr" (ohne Countdown). Vorher klappte die Kachel ein, wanderte in
  die Scroll-Liste und der Hinweis war im Compact-Modus ausgeblendet – das wirkte wie ein
  Bug. Nach Ablauf der Pause wird der Button automatisch wieder freigegeben
  (`updateTimerNotices`).

---

## [1.4.2] – 2026-05-31

### Geändert

- **Dashboard-Übersicht: Korrelation durch Tätigkeits-Anteile ersetzt**
  (`dashboard-app.js`): Statt der personenübergreifenden Pearson-Korrelation zeigt die
  Übersicht jetzt zwei club-weite Kennzahlen: (A) prozentualer Anteil jeder Tätigkeit an
  der geleisteten Arbeit (ohne Anwesenheit, Summe 100%) und (B) je anwesenheitspflichtiger
  Tätigkeit (Wachdienst/Sanitätsdienst/Helfer) deren Anteil an der Anwesenheit. Neue reine
  Funktionen `activityShares` und `attendanceCoverage`.

---

## [1.4.1a] – 2026-05-31

### Geändert

- **Editor leitet Dauern beim Speichern ab** (`editor-app.js`): Beim „☁ Speichern"
  wird `dauer_ms` jedes Stops aus dem aktuellen Struktur-Stand neu berechnet
  (`Stop − zugehöriger Start`, sequentielles Pairing pro `nutzer|typ`). Damit können
  gespeicherte Dauern nicht mehr im Widerspruch zu ihren Zeitstempeln stehen (z. B.
  nach Löschen/Hinzufügen/Verschieben von Einträgen oder bei Auto-Stops). Neue reine
  Funktion `recomputeDurations`.
- **Striktes Plausibilitäts-Gate beim Speichern**: Offene Starts, Stops ohne Start
  und Doppel-Starts blockieren das Speichern (Hinweis + Sprung in den
  Validierungs-Tab, via `validatePairs`). Verdächtig kurze Paare und Auto-Stop-Reviews
  bleiben reine Hinweise und blockieren nicht.

---

## [1.4.1] – 2026-05-30

Patch-Release. Konsistente, lesbare Benutzer-IDs bei der Nutzeranlage und
Klarnamen-Anzeige im Editor.

### Geändert

- **Namensbasierte Benutzer-IDs bei der Nutzeranlage** (`admin-app.js`,
  `lifeguardclock.js`): Neu angelegte Nutzer erhalten künftig einen
  lesbaren, stabilen Slug aus dem Namen (z. B. `Leon Lied` → `leon_lied`)
  statt einer zufälligen UUID (`u33b7561e-…`). Neue Helfer `slugify` und
  `genUserId` mit Umlaut-/Diakritika-Behandlung und Kollisions-Suffix
  (`_2`, `_3`, …) gegen bestehende IDs **und** Tombstones. Der Algorithmus
  reproduziert die bestehende Konvention der vordefinierten Nutzer. IDs
  bleiben nach der Anlage stabil (Umbenennung ändert die ID nicht).
- **Editor zeigt Klarnamen statt interner IDs** (`editor-app.js`): Die
  Cloud-Dateiauswahl löst die User-ID jeder PIF-Datei über `lgc_users`
  zum Anzeigenamen auf (`2026-05 – Leon Lied` statt
  `2026-05 – u33b7561e-…`); unbekannte IDs fallen auf die ID zurück.

### Migration

- Einmalige Bereinigung der zwei verbliebenen UUID-Bestands-IDs in der
  Cloud (Nutzerliste + zugehörige PIF-Dateien): ein Nutzer auf
  Namens-Slug umgestellt, ein ausgemusterter Testaccount samt PIF
  entfernt (Tombstones gesetzt, damit Geräte beim Sync konvergieren).

### Tests

- `tests/test_admin.html`: neue Suite für `slugify`/`genUserId`
  (Umlaute/ß, Diakritika, Sonderzeichen, Kollisionen, Fallback) ersetzt
  die veralteten Zeitstempel-ID-Tests.

---

## [1.4.0] – 2026-05-28

Minor-Release. Stabilitäts- und Konsistenz-Bundle aus mehreren
Code-Review-Befunden. Schwerpunkt: PIF-Konsistenz an Monatsgrenzen,
Multi-Device-Robustheit ohne ETag/Locking, dynamische Labels.

### Behoben

- **PIF-Push verliert Tageswechsel-Auto-Stops an Monatsgrenzen**
  (`lifeguardclock.js`, `pushUserPif`): Bisher filterte
  `e.zeitstempel?.startsWith(month)`. Tageswechsel-Auto-Stops am 1.
  eines Monats (z. B. `2026-06-01T03:59:59.999Z`) gehören logisch zum
  Vormonat — wurden aber durch den Kalender-Prefix-Filter aussortiert
  und nie in die Cloud geschrieben. Neu: Filter nach
  `logicalMonthFromIso(zeitstempel) === month`. Neue zentrale Helper
  `logicalDayFromIso` und `logicalMonthFromIso` (dayBoundaryHour-aware).
- **Mutex/AutoStart-Checks ignorierten Cross-Device-Drift**
  (`lifeguardclock.js`, `handleAction`): Bisher wurde nur der gedrückte
  Typ mit dem Log reconciled. Mutex- und AutoStartKeys-Logik prüfte
  weiter den lokalen `state`-Cache — wenn ein anderes Gerät einen
  Mutex-Typ aktiviert hatte und der lokale state noch falsch war,
  konnten parallele offene Sessions entstehen oder doppelte
  Anwesenheits-Starts. Neu: `rebuildStateFromLog(currentUser.id)` ganz
  oben in `handleAction` — reconciled **alle** TYPES aus dem Log.
  `rebuildStateFromLog` optimiert mit `changed`-Check (keine
  unnötigen Cloud-Sync-Trigger).
- **dayBoundary-Label hardcoded „04:00"** (`lifeguardclock.js`,
  `editor-app.js`, `autoReasonLabel`): Bei abweichendem
  `dayBoundaryHour` wurde der Tooltip falsch angezeigt. Neu: Label
  baut die Stunde dynamisch aus `CONFIG.dayBoundaryHour`.
- **Hardcoded Datum 2026-05-08 im Admin-Konsolidierer**
  (`admin-app.js`): Cutoff stammt jetzt aus `CONFIG.logStartDate`;
  ist die Variable nicht gesetzt, gilt kein Cutoff. Verhindert
  versehentliches Verwerfen legitimer Altdaten bei Saison-Wechsel
  oder Reimport.

### Hinzugefügt

- **Editor: Cross-Month-Move bei Auto-Stop-Anpassung**
  (`editor-app.js`): Wenn die korrigierte Stop-Zeit einen anderen
  logischen Monat trifft als die Quell-PIF, wird der Eintrag jetzt
  korrekt verschoben statt in der falschen PIF zu bleiben.
  Insert-then-Tombstone-Reihenfolge: neuer Eintrag (neue ID,
  `movedFromId` als Audit-Trail) in Ziel-PIF via
  `_saveEntriesToCloudPif`, dann Tombstone (`deleted: true,
  deletedAt, movedToMonth`) in Quell-PIF. Fail-fast: schlägt der
  Insert in die Ziel-PIF fehl, bleibt der Original-Eintrag
  unverändert.
- **`logicalDayFromIso`/`logicalMonthFromIso` Helper**
  (`lifeguardclock.js`, `editor-app.js`): Zentrale
  dayBoundaryHour-aware Tag-/Monatsableitung. Spec aus
  `docs/superpowers/specs/2026-05-22-logical-month-day-design.md`
  umgesetzt.

### Tests

- **handleAction Integrationstests** (`tests/test_LifeguardClock.html`):
  4 echte End-to-End-Tests gegen die handleAction-Funktion (statt
  Hilfslogik-Tests):
  - A: nach Auto-Stop blockiert manueller Stop
  - B: Mutex erkennt aktiven Wachdienst aus Log trotz state-Drift
  - C: AutoStart erkennt aktive Anwesenheit aus Log → kein zweiter Start
  - D: Tageswechsel-Stop 01.06. 03:59 landet logisch im Mai-PIF;
       Regressionstest gegen alten `startsWith`-Filter
- **logicalMonthFromIso Suite** (6 Tests): Kalendermonat,
  Tageswechsel am 1., exakt 04:00, 23:59, null/leer, PIF-Push-Filter-
  Regressionstest.
- **Test-Setup-Erweiterungen**: `handleAction`, `setTypeActive`,
  `getUserState`, `fmtDuration`, `silentConfigCheck` (Stub).
- **Dashboard-Tests Suite 5/6**: Nutzen jetzt paired start/stop (vorher
  verwaiste Stops mit `dauer_ms` — seit `ac2f7a5` nicht mehr gezählt;
  Suite 13/14 wurden damals umgestellt, 5/6 vergessen).
- Alter Tageswechsel-Test (`stop-Zeitstempel ist exakt 04:00:00`)
  umgeschrieben auf `03:59:59.999` (v1.3.17-Verhalten).

### Service Worker

- `CACHE_NAME` jetzt `lgc-shell-v1.4.0` (auto-derived).

### Version

- `APP_VERSION = '1.4.0'`

---

## [1.3.18] – 2026-05-28

### Hinzugefügt

- **Auto-Stop-Reasons** (`lifeguardclock.js`): Optionales Feld
  `autoReason` für Stop-Einträge mit `auto: true`. Sechs Quellen
  schreiben jetzt mit Reason: `maxDuration`, `zeitfensterEnd`,
  `dayBoundary`, `shutdown`, `adminUserStop`, `adminStopAll`. Zentrale
  Konstante `AUTO_REASONS` + `autoReasonLabel()`-Helper für
  Klartext-Anzeige. Bestehende Einträge ohne `autoReason` bleiben
  gültig (Fallback „Automatisch erzeugter Stop").
- **Auto-Stop-Review im Editor-Validator** (`editor-app.js`,
  `editor.html`): „Alles prüfen" zeigt zusätzlich „Auto-Stop prüfen"-
  Karten für die 4 reviewbaren Reasons (`maxDuration`, `zeitfensterEnd`,
  `dayBoundary`, `shutdown`). Pro Karte: **✓ Korrekt** (setzt
  `confirmed: true` + `confirmedAt`) oder **🕐 Anpassen & bestätigen**
  (neuer Zeitstempel + neu berechnete `dauer_ms` + `confirmed: true` +
  `editedAt`). Bestätigte Einträge tauchen beim nächsten Validate
  nicht mehr auf. `adminUserStop`/`adminStopAll` werden nicht als
  Review-Issues gezeigt (bewusste Admin-Aktionen).
- **Auto-Badge zeigt confirmed-Status** (`editor-app.js`,
  `editor.html`): In der normalen Editor-Tabelle erscheint das
  Auto-Badge **orange** für unbestätigte Auto-Stops und **grau mit ✓**
  für bestätigte. Tooltip zeigt den konkreten Reason
  („Max-Dauer erreicht", „Zeitfenster abgelaufen" usw.) und bei
  confirmed zusätzlich „geprüft & bestätigt".
- **Event-Zeitfenster für beliebige Typen** (`admin-app.js`,
  `lifeguardclock.js`): Admin kann beim Anlegen eines Events Zeitfenster
  für **alle** Typen setzen (nicht nur die mit `requiresZeitfenster`).
  Neue Helper-Funktion `typeNeedsZfCheck(type)`: ein Typ ohne
  `requiresZeitfenster` (z. B. Anwesenheit) wird **temporär** unter
  ZF-Pflicht gestellt, solange ein Event-Override für ihn aktiv ist.
  Außerhalb des Events verhält sich der Typ wieder unbeschränkt.
  Greift in `handleAction` (Start-Sperre), `checkZeitfensterEnd`
  (Auto-Stop bei Zeitfenster-Ende) und `syncDashboard`
  (Button-Zustand).

### Behoben

- **Hardcoded Tagesgrenze im Editor** (`editor-app.js`,
  `buildValidationIssues`): `const DAY_BOUNDARY = 4;` war hartcodiert.
  Jetzt aus `CONFIG?.dayBoundaryHour ?? 4` — konsistent mit Stempeluhr,
  Dashboard und Admin.

### Tests

- Neue Suite **typeNeedsZfCheck** (5 Tests) für die Event-Override-Logik.
- Roundtrip-Test um `autoReason` erweitert; Rückwärtskompatibilität
  („Alt-Eintrag ohne autoReason bleibt gültig") als eigener Test.

### Service Worker

- `CACHE_NAME` jetzt `lgc-shell-v1.3.18` (auto-derived).

### Version

- `APP_VERSION = '1.3.18'`

---

## [1.3.17] – 2026-05-28

### Behoben

- **Verwaister Tageswechsel-Auto-Stop im Dashboard** (`dashboard-app.js`,
  `lifeguardclock.js`): `checkDayBoundary` schrieb den Auto-Stop bei
  04:00:00.000 exakt — `entryLogicalDay` rechnet diesen Zeitstempel zum
  Folgetag, der zugehörige Start lag aber im Vortag. Dashboard meldete
  daher „Stop ohne Start", obwohl der Editor das Pair korrekt sah
  (Editor paart über alle Tage hinweg, Dashboard pro Tag).

  **Stempeluhr-Fix** (`lifeguardclock.js`, `checkDayBoundary`): Auto-Stop
  wird jetzt 1 ms vor der Tagesgrenze geschrieben (03:59:59.999), damit
  er logisch zum Vortag gehört.

  **Dashboard-Fix** (`dashboard-app.js`, `buildDB`): Verwaiste Stops mit
  `dauer_ms > 0` werden nicht mehr verworfen. Der Start-Zeitstempel wird
  aus `stopTs - dauer_ms` abgeleitet; ist der berechnete Start-Tag ein
  anderer als der Stop-Tag, wird die Dauer dem **Tag des Starts**
  zugerechnet. Bestehende Falscheinträge (z. B. vor v1.3.17 generierte
  Auto-Stops um exakt 04:00:00) werden damit rückwirkend korrekt
  ausgewertet — keine Datenmigration nötig.

### Service Worker

- `CACHE_NAME` jetzt `lgc-shell-v1.3.17` (auto-derived).

### Version

- `APP_VERSION = '1.3.17'`

---

## [1.3.16] – 2026-05-27

### Geändert

- **Auto-Stop-Tooltip korrigiert** (`lifeguardclock.js`): Der Tooltip am
  „Auto"-Badge im Stempeluhr-Admin-Log-Viewer lautete fälschlich
  „Automatisch beim Schließen der Seite". Aktuell: „Automatisch
  erzeugter Stop" — passt zu allen Auto-Stop-Quellen (Max-Dauer,
  Zeitfenster-Ende, Tageswechsel, Admin-Stopp).

### Hinzugefügt

- **Auto-Badge im Editor** (`editor-app.js`, `editor.html`): Stop-Einträge
  mit `auto: true` werden in der Editor-Tabelle mit einem orangen
  „Auto"-Badge gekennzeichnet (Tooltip: „Automatisch erzeugter Stop").
  Erleichtert Korrekturen, weil automatische und manuelle Stops sofort
  unterscheidbar sind.
- **Notfallmodus-Hinweis im Stempeluhr-Admin** (`LifeguardClock.html`):
  Banner unter den Admin-Tabs weist darauf hin, dass Korrekturen regulär
  über den Editor erfolgen sollen; der Stempeluhr-Admin ist nur für
  Notfälle und Cloud-Einrichtung gedacht.
- **Betriebsregeln-Abschnitt** (`DOKUMENTATION.md`): Neuer Abschnitt
  „Empfohlene Betriebsregeln" dokumentiert Multi-Device-Empfehlungen,
  Editor-vs-Stempeluhr-Admin-Trennung und Verhalten bei Auto-Stops.
- **Tests für state↔Log-Reconciliation** (`tests/test_LifeguardClock.html`):
  Neue Suite mit 4 Fällen — state drift in beide Richtungen,
  Auto-Stop-Folgeverhalten, frischer State nach PIF-Merge.

### Service Worker

- `CACHE_NAME` jetzt `lgc-shell-v1.3.16` (auto-derived).

### Version

- `APP_VERSION = '1.3.16'`

---

## [1.3.15] – 2026-05-27

### Behoben

- **Doppelstart/Doppelstop bei state-Log-Drift verhindert**
  (`lifeguardclock.js`, `handleAction`): Bisher wurde nur der lokale
  `state`-Cache geprüft. Bei Multi-Device-Sync, Editor-Korrekturen oder
  stale UI konnte ein bereits gestoppter Typ erneut gestoppt werden
  (oder ein aktiver Typ doppelt gestartet). Konkretes Symptom: nach
  Auto-Stop nach 6h Sanitätsdienst war ein weiterer manueller Stop
  möglich; Sessions konnten parallel laufen.
- **State-Log-Reconciliation** (`lifeguardclock.js`, `handleAction`):
  Vor jeder Aktion gewinnt das lokale Log über den state-Cache.
  `getTypeStartMs` ist die Wahrheit; `state[key]` wird ggf. korrigiert.
- **Start-Schranke für nicht-verlängerbare Typen**: Start wird abgelehnt
  wenn bereits aktiv (Toast „bereits aktiv seit HH:MM"). Typen mit
  `maxDurationMs` (Wachdienst, Sanitätsdienst) laufen weiterhin in den
  bestehenden Verlängern-Pfad.
- **Stop-Schranke**: Stop wird abgelehnt wenn nicht aktiv (Toast
  „nicht aktiv"). Schützt vor Doppel-Stop und stale-UI-Race.

### Service Worker

- `CACHE_NAME` jetzt `lgc-shell-v1.3.15` (auto-derived).

### Version

- `APP_VERSION = '1.3.15'`

---

## [1.3.14] – 2026-05-27

### Behoben

- **Dashboard-UI rendert nach Event-Sync neu** (`lifeguardclock.js`,
  `silentConfigCheck`): Bisher wurde nach dem Laden eines neuen/geänderten
  Events nur das `📅`-Badge im Header aktualisiert. Der eingeloggte Nutzer
  sah weiter den alten Start-Button (disabled mit alten Zeitfenstern).
  Jetzt ruft die Funktion `syncDashboard()` auf, wenn sich `ACTIVE_EVENT`
  geändert hat — Buttons/Notices reflektieren sofort das neue Zeitfenster.
- **Tageswechsel triggert Event-Reload** (`lifeguardclock.js`,
  `checkDayBoundary`): Beim 4-Uhr-Tageswechsel wird `silentConfigCheck()`
  sofort aufgerufen. Damit kennt das Tablet ein für „heute" neu gültiges
  Event ab der ersten Sekunde des neuen Tages, statt erst beim nächsten
  stündlichen Sync (max. 60 min Verzögerung).

### Service Worker

- `CACHE_NAME` jetzt `lgc-shell-v1.3.14` (auto-derived).

### Version

- `APP_VERSION = '1.3.14'`

---

## [1.3.13] – 2026-05-27

### Behoben

- **Stündlicher Event-Sync** (`lifeguardclock.js`): `silentConfigCheck` wurde
  bisher nur einmal beim App-Start aufgerufen. Events aus `lgc_events.json`,
  die der Admin nach dem letzten Tablet-Start anlegt, wurden nie nachgeladen —
  die Stempeluhr arbeitete mit veralteten oder fehlenden Zeitfenstern.
  Ein `setInterval` (60 Minuten) sorgt jetzt dafür, dass Events, Typen und
  das Deploy-Signal regelmäßig im Hintergrund abgerufen werden.

### Service Worker

- `CACHE_NAME` jetzt `lgc-shell-v1.3.13` (auto-derived).

### Version

- `APP_VERSION = '1.3.13'`

---

## [1.3.12] – 2026-05-26

### Hinzugefügt

- **Nutzer-Tombstones mit Metadaten** (`admin-app.js`, `lifeguardclock.js`):
  Beim Löschen eines Nutzers im Admin wird ein Eintrag in `removedUsers`
  geschrieben mit `{id, name, deletedAt, deletedBy}` zusätzlich zur
  Legacy-`removedIds`-Liste. Damit ist nachvollziehbar, wer wann gelöscht
  wurde. Rückwärtskompatibel — alte Clients lesen weiterhin `removedIds`,
  beim nächsten Save wird das neue Format mitgeschrieben.
- **Admin-Export enthält jetzt Tombstones** (`admin-app.js`): `removedIds`
  und `removedUsers` werden mit-exportiert. Sonst kämen gelöschte Nutzer
  beim Wiederherstellen eines Exports zurück.
- **Dashboard-Warnung bei Gerätedateien** (`dashboard-app.js`): Beim
  manuellen Ordner-Import zeigt das Dashboard einen Warntoast, wenn
  Gerätedateien (`lgc_<device>_<date>.json`) statt PIFs (`lgc_pif_*.json`)
  geladen wurden. Gerätedateien sind nur Backup; offizielle Auswertung
  läuft über PIFs.

### Geändert

- **SW `CACHE_NAME` aus `APP_VERSION` abgeleitet** (`sw.js`):
  `importScripts('./version.js')` lädt `APP_VERSION` in den SW-Kontext,
  dann wird `CACHE_NAME = 'lgc-shell-v' + APP_VERSION` gebaut. Damit
  ist die Cache-Version automatisch synchron zur App-Version — Release
  muss nur noch `version.js` bumpen.
- **`_saveEntriesToCloudPif` 3-way merge** (`editor-app.js`): Statt
  GET+append+PUT jetzt `mergeWithFreshCloud` mit leerem Snapshot.
  Konsistent zu `saveToCloud` und `savePifHrefs`. Tablet-Pushes
  zwischen GET und PUT überleben.
- **Tablet liest `removedUsers` bevorzugt** (`lifeguardclock.js`
  `syncUsersFromCloud`): wenn vorhanden, werden IDs daraus extrahiert;
  sonst Legacy-`removedIds`.

### Tests

- `tests/test_sw.html` lädt jetzt `version.js`, leitet CACHE_NAME analog
  zur SW-Logik ab. Neue Tests: „CACHE_NAME wird aus APP_VERSION
  abgeleitet" und „APP_SHELL enthält version.js".

### Release-Workflow

- Ab v1.3.12: nur noch `version.js` (APP_VERSION) + `make-release.ps1`
  (Version-String) + `README.md` bumpen. `sw.js` und `tests/test_sw.html`
  ziehen automatisch nach. Release-Skill `lifeguardclock-release`
  entsprechend ausgedünnt.

### Service Worker

- `CACHE_NAME` jetzt `lgc-shell-v1.3.12` (auto-derived).

### Version

- `APP_VERSION = '1.3.12'`

---

## [1.3.11] – 2026-05-26

### Behoben (kritisch P0)

- **Dashboard zählte gelöschte Einträge mit** (`dashboard-app.js`):
  Beim Import aus File-Load, Ordner-Load und Cloud-Load wurden
  Tombstones (`deleted: true`) nicht herausgefiltert. Konsequenz:
  Stunden-Summen (Wachdienst, Sanitätsdienst etc.) konnten Einträge
  enthalten, die im Editor längst gelöscht waren. Editor zeigte
  korrekte Werte, Dashboard zeigte zu hohe.
- Fix: `takeUniqueImportedEntries` filtert Tombstones direkt nach der
  Normalisierung weg (Single-Choke-Point für alle drei Load-Pfade).
  Zusätzlich defensive Filterung in `buildDB`-Pair-Walk, falls neue
  Load-Pfade an `takeUniqueImportedEntries` vorbeigeführt werden.

### Service Worker

- `CACHE_NAME` auf `lgc-shell-v47` erhöht.

### Version

- `APP_VERSION = '1.3.11'`

---

## [1.3.10] – 2026-05-26

### Behoben

- **Editor-Tabellen-Validation** (`validatePairs` in `editor-app.js`)
  übersprang Tombstones nicht beim Pair-Walk. Bei Personen mit
  gelöschten Einträgen zwischen Live-Stempeln wurden die Live-Pairs
  fälschlich mit ⚠ markiert („Kein passendes Gegenstück"), weil die
  Walk-Logik durch die Tombstones „durchlief" und Start/Stop nicht
  mehr richtig paaren konnte. Fix: `if (e.deleted) continue;` beim
  Gruppieren — eine Zeile. Die ⚠-Markierungen auf legitimen Paaren
  sind weg.

### Service Worker

- `CACHE_NAME` auf `lgc-shell-v46` erhöht.

### Version

- `APP_VERSION = '1.3.10'`

---

## [1.3.9] – 2026-05-26

### Hinzugefügt

- **Versions-Anzeige im Header** von Editor, Dashboard und Admin —
  klein und dezent direkt hinter dem Titel (z.B. „LifeguardClock
  Editor v1.3.9").
- **`version.js`** als einzige Quelle für `APP_VERSION` — wird von
  allen vier Apps (LifeguardClock, Editor, Dashboard, Admin) geladen.
  Beim Release nur noch eine Stelle bumpen statt vier.

### Geändert

- `lifeguardclock.js`: `APP_VERSION`-Deklaration entfernt (kommt jetzt
  aus `version.js`).
- `sw.js`: `version.js` in APP_SHELL aufgenommen.
- `make-release.ps1`: `version.js` ins Release-ZIP.

### Service Worker

- `CACHE_NAME` auf `lgc-shell-v45` erhöht.

### Version

- `APP_VERSION = '1.3.9'`

---

## [1.3.8] – 2026-05-25

### Behoben (kritisch)

- **Tombstones überlebten den Editor-Reload nicht** (`editor-app.js`):
  `normalizeLogEntries` baute beim Load ein neues Eintragsobjekt zusammen
  und kopierte nur explizit gelistete Felder (`id`, `nutzer`, `typ`,
  `aktion`, `zeitstempel`, `dauer_ms`). Optionale Felder wie `deleted`,
  `deletedAt` und `auto` wurden dabei verworfen. Konsequenz: Editor-
  Löschungen waren nach Save zwar im PIF korrekt mit `deleted: true`,
  aber beim nächsten Reload kam der Eintrag wieder „lebend" ins
  `logData.log`. Tombstones wirkten als hätten sie nie existiert.
- Fix: `{ ...e, id: e.id ?? fallbackId }` — alle Felder durchreichen.
  Betrifft die drei Load-Pfade `loadFromCloud`, `loadFile` und
  `fetchAndValidate` (Validierungs-Panel hat damit auch keine
  False-Positives mehr durch übersehene Tombstones).

### Service Worker

- `CACHE_NAME` auf `lgc-shell-v44` erhöht.

### Version

- `APP_VERSION = '1.3.8'`

---

## [1.3.7] – 2026-05-25

### Hinzugefügt

- **PIF-Sync-Status (eigener Topf)**: `pushUserPif` und `fetchUserPif`
  schreiben Erfolge/Fehler jetzt nach `lgc_pif_last_ok` und
  `lgc_pif_errors` (separat von `syncToCloud` für Device-Backup-Logs).
  Damit ist sichtbar, ob die operativ wichtigen PIF-Dateien — die der
  Editor und alle Stunden-Reports verwenden — sauber synchronisiert
  sind. War der Hauptgrund, warum bei Melanie der Daten-Verlust
  unbemerkt blieb: `syncToCloud` leuchtete grün, `pushUserPif` schluckte
  Fehler still.
- Cloud-Status-Anzeige zeigt jetzt zwei Zeitstempel (Device-Sync +
  PIF-Sync) und zwei Fehler-Banner (Device-Fehler + PIF-Fehler). Bei
  PIF-Fehlern wird die Statusleiste rot, auch wenn der Device-Sync OK
  ist.
- **Auto-Backup vor destruktiven Wipes**: `btn-clr` (aktuelles
  Monats-Log leeren), `btn-clearstamps` (alle Stempeldaten löschen)
  und `btn-reset` (Gerät zurücksetzen) erzeugen vor der Löschung
  automatisch einen JSON-Download mit allen `lgc_log_*`, `lgc_backup_*`,
  `lgc_state` und `lgc_users`. So gehen pending Tablet-Pushes (z.B.
  Auto-Stops die noch nicht in der Cloud sind) nicht verloren.

### Geändert

- **Editor „Alles löschen"**: wenn ein PIF geladen ist, werden alle
  Einträge tombstoned statt physisch gelöscht — sonst würde das Tablet
  beim nächsten Sync alles wieder hochpushen.
- Admin-PW-Hint zeigt PIF-Fehler bevorzugt vor Device-Fehlern (PIF ist
  operativ wichtiger).

### Service Worker

- `CACHE_NAME` auf `lgc-shell-v43` erhöht.

### Version

- `APP_VERSION = '1.3.7'`

---

## [1.3.6] – 2026-05-25

### Behoben

- **Validierungs-Save (`savePifHrefs`)** schreibt nicht mehr blind, sondern
  re-GETtet jeden PIF vor dem PUT und appliziert die Editor-Diffs (Adds,
  Edits, Tombstones) gegen den Snapshot vom Validation-Load. Tablet-Pushes,
  die seit „☁ Alle prüfen" passiert sind, überleben den Save.
- **Monats-Cleanup (`runMonthCleanupCloud`)** macht 3-way merge pro
  modifiziertem PIF — gleiche Logik wie `saveToCloud` und `savePifHrefs`.
  Das Bulk-Load-Window zum Write ist substanziell; Tablet-Pushes in der
  Zwischenzeit gehen jetzt nicht mehr verloren.
- **Cleanup-Tombstone-Detektion**: Nachdem v1.3.5 `removeShortPairs` und
  `removeOrphanStops` auf Tombstones umgestellt hatte, war
  `cleaned.length !== orig.length` immer false → die Cleanup-Statistik
  zeigte „alle Einträge sind korrekt" obwohl Kurzpaare gefunden wurden.
  Neue Helper-Funktion `newlyTombstoned(orig, cleaned)` detektiert
  korrekt frisch markierte Tombstones. Confirm-Text angepasst auf „als
  gelöscht markiert (Tombstone, im PIF erhalten)".
- **`_saveEntriesToCloudPif` (Mehrpersonen-Modal)** macht ID-Dedup:
  Einträge mit IDs, die schon in der Cloud-PIF stehen, werden nicht doppelt
  eingefügt — schützt vor Duplikaten bei Double-Click oder Retry.

### Service Worker

- `CACHE_NAME` auf `lgc-shell-v42` erhöht.

### Version

- `APP_VERSION = '1.3.6'`

---

## [1.3.5] – 2026-05-25

### Hinzugefügt

- **Tombstones (soft-delete) für Stempel-Einträge**: Statt Einträge im Editor
  oder Admin-Edit-Modal physisch zu entfernen, werden sie mit
  `deleted: true` und `deletedAt: ISO` markiert. Im PIF bleibt die Markierung
  erhalten → Tablet pushed gelöschte Einträge nicht wieder hoch (löst die
  „immer-wieder-hochgepusht"-Schleife).
- **Cloud→Lokal-Tombstone-Sync**: `mergeUserEntries` (Tablet) überträgt
  Cloud-Tombstones auf gleichnamige lokale Einträge. Wenn der Editor auf
  Gerät A einen Eintrag löscht, übernimmt das Tablet beim nächsten
  `fetchUserPif` die Löschmarkierung.

### Geändert

- **Editor** (`editor-app.js`): `deleteEntry`, `applyDoubleStartFix`,
  `applyDeleteFix`, `removeShortPairs`, `removeOrphanStops` setzen
  Tombstones statt zu filtern. `visibleLog`, `renderPersonFilter`,
  `populateTypSelect`, Validation, Anwesenheits-Check und
  Pair-Detection-Funktionen überspringen Tombstones.
- **Tablet** (`lifeguardclock.js`): `findLogKeyForOpenStart`,
  `calcDuration`, `calcDurationMs`, `getTypeStartMs`, `rebuildStateFromLog`,
  `computeHours`, `computeHoursFromPIFs`, `renderAdmin`, CSV-Export, das
  Admin-Edit-Modal sowie die Auto-Stop-Suppression in `pushUserPif`
  ignorieren Tombstones. Das Admin-Edit-Modal setzt Tombstones beim
  Speichern, statt Einträge physisch zu löschen.
- **Admin-Import** (`admin-app.js`): Auto-Stop-Suppression beim PIF-Import
  überspringt Tombstones (analog `pushUserPif`).

### Bekannte Einschränkung

- Bei zukünftiger PIF-Bereinigung müssen Tombstones älter als X Monate
  separat aufgeräumt werden, sonst wächst der PIF langsam an. Reine
  Audit-Funktion bleibt erhalten.

### Service Worker

- `CACHE_NAME` auf `lgc-shell-v41` erhöht.

### Version

- `APP_VERSION = '1.3.5'`

---

## [1.3.4] – 2026-05-25

### Hinzugefügt

- **Editor und Dashboard als eigenständige PWAs installierbar**:
  Beide Seiten haben jetzt eigene Web-Manifests (`manifest-editor.json`,
  `manifest-dashboard.json`) mit eigenen Icons (`Logo-Editor.png`,
  `Logo-Dashboard.png`, je 1024×1024) und registrieren den Service Worker
  selbst. Auf dem Smartphone können sie damit über „Zum Startbildschirm
  hinzufügen" als separate Fullscreen-Apps installiert werden — getrennt
  von der LifeguardClock-Haupt-PWA.

### Service Worker

- `CACHE_NAME` auf `lgc-shell-v40` erhöht. APP_SHELL um die zwei neuen
  Manifests + zwei neuen Icons erweitert.

### Build

- `make-release.ps1` packt die neuen Manifests und Icons mit ins ZIP.

### Version

- `APP_VERSION = '1.3.4'`

---

## [1.3.3] – 2026-05-24

### Behoben

- **Editor schreibt PIFs nicht mehr blind überschreibend** (`editor-app.js`):
  `saveToCloud` lädt vor dem PUT den aktuellen Cloud-Stand neu und legt die
  Editor-Diffs (Adds, Edits, Löschungen) gegen den Snapshot vom Load darüber.
  Damit überleben Tablet-Pushes (Auto-Stops, neue Stempel), die zwischen Load
  und Save passieren, statt vom blinden PUT verworfen zu werden. Wenn beim
  Save neue Tablet-Einträge erkannt wurden, wird die Editor-UI nach dem
  Speichern aktualisiert (Toast: "Gespeichert. N neue Tablet-Einträge übernommen.").
- Greift nur für PIF-Dateien (multi-writer); alte Single-Writer-Backups
  verhalten sich wie bisher.

### Bekannte Einschränkung

- Editor-Löschungen bleiben weiterhin nicht sticky — wenn der Editor einen
  Eintrag löscht, kann das Tablet ihn beim nächsten Push wieder einfügen.
  Wird in v1.3.4 mit Tombstone-Pattern (soft-delete via `deleted`-Flag) gelöst.

### Service Worker

- `CACHE_NAME` auf `lgc-shell-v39` erhöht.

### Version

- `APP_VERSION = '1.3.3'`

---

## [1.3.2] – 2026-05-24

### Behoben

- **Editor-Validierung: keine False-Positives mehr durch Auto-Stops** (`editor-app.js`):
  `fetchAndValidate` hat alle Einträge mit `auto: true` vor dem Walken gefiltert.
  Damit fielen legitime Auto-Stops (Zeitfenster-Ende, mutex) weg und Sessions
  wurden fälschlich als „Vergessen auszustempeln" oder „Doppelt eingestempelt"
  markiert. Auto-Einträge werden jetzt mitgewertet — die Paarung stimmt mit der
  Tabellen-Ansicht überein.

### Service Worker

- `CACHE_NAME` auf `lgc-shell-v38` erhöht.

### Version

- `APP_VERSION = '1.3.2'`

---

## [1.3.1] – 2026-05-23

### Behoben

- **Editor: „Speichern" hängt nicht mehr unbegrenzt** (`editor-app.js`):
  `saveToCloud` bricht jetzt nach 20 Sekunden via `AbortController` ab, wenn die
  Cloud nicht antwortet. Der „⏳ Speichere…"-Button wird wieder aktiv und der
  Nutzer bekommt einen klaren Hinweis statt eines hängenden UI-Elements.
  Auslöser war ein Nextcloud-DB-Stau (`oc_activity`-Tabelle korrupt), der zu
  ≥30-sekündigen Antwortzeiten auf PUT führte.

### Service Worker

- `CACHE_NAME` auf `lgc-shell-v37` erhöht.

### Version

- `APP_VERSION = '1.3.1'`

---

## [1.3.0] – 2026-05-22

### Geändert

- **Rollback auf v1.2.5-Stand**: App-Logik (`editor-app.js`, `lifeguardclock.js`, `sw.js`,
  Tests) auf den Stand von v1.2.5 zurückgesetzt. Die Änderungen aus v1.2.6–v1.2.10
  (ETag-Concurrency, updatedAt-Merge, logischer Tag, FileLocked-Retry) werden in einem
  separaten Branch überarbeitet und danach als v1.4 ausgerollt.

### Service Worker

- `CACHE_NAME` auf `lgc-shell-v36` erhöht (erzwingt Cache-Neuaufbau auf allen Geräten).

### Version

- `APP_VERSION = '1.3.0'`

---

## [1.2.10] – 2026-05-22

### Behoben

- **Editor: Speichern schlägt nicht mehr bei gesperrter Datei fehl** (`editor-app.js`):
  `saveToCloud`, `savePifHrefs` und `pifPutWithMerge` laufen bei HTTP 423 (FileLocked)
  jetzt bis zu 4-mal mit 1,5 s Pause nach, bevor sie aufgeben. Damit übersteht der
  Editor kurze Sperren durch gleichzeitige Sync-Clients (Tablet-Hintergrund-Sync,
  Nextcloud-Desktop-Client) ohne Fehlermeldung.

### Service Worker

- `CACHE_NAME` auf `lgc-shell-v35` erhöht.

### Version

- `APP_VERSION = '1.2.10'`

---

## [1.2.9] – 2026-05-22

### Behoben

- **Admin-Passwort-Sperre überlebt Seitenreload** (`lifeguardclock.js`):
  Nach 3 Fehlversuchen wurde `_adminPwLockUntil` nur im Arbeitsspeicher gehalten.
  Ein Reload der Seite setzte die 5-Minuten-Sperre zurück. Die Sperre wird nun
  in localStorage (`lgc_admin_pw_lock`) gespeichert und beim Laden
  wiederhergestellt. Bei erfolgreichem Login und nach Ablauf der Sperrzeit
  wird der Eintrag automatisch entfernt.

### Service Worker

- `CACHE_NAME` auf `lgc-shell-v34` erhöht.

### Version

- `APP_VERSION = '1.2.9'`

---

## [1.2.8] – 2026-05-22

### Behoben

- **Monatszuordnung verwendet jetzt den logischen lokalen Tag statt UTC** (`lifeguardclock.js`, `editor-app.js`):
  Stempel kurz nach Mitternacht (lokal 22:00–04:00 in DE/CEST) landeten bisher
  im UTC-Monat statt im logischen lokalen Monat. Beispiel: Stempel um lokal
  `01.06. 00:30` (UTC `31.05. 22:30`) wurde dem Mai zugeordnet. Mit
  `CONFIG.dayBoundaryHour = 4` ist es jetzt korrekt der 31.05. logisch (Vortag).
  Der `pushUserPif`-Filter, alle 6 `monthFromIso`-Aufrufer im Editor und die
  Validierungs-Tagesgrenze in `buildValidationIssues` (vorher hardcoded
  `DAY_BOUNDARY = 4` + UTC-Slice — doppelter Bug) nutzen jetzt einheitliche
  Helper.

### Hinzugefügt

- **Neue Helper `logicalDayFromIso(iso, dayBoundaryHour)` und `logicalMonthFromIso(iso, dayBoundaryHour)`**
  (`lifeguardclock.js`, `editor-app.js`): zentrale Logik für die lokale
  Tag/Monat-Zuordnung mit Tagesgrenzen-Berücksichtigung. ISO-Strings werden in
  lokale Komponenten zerlegt, vor `dayBoundaryHour` gelten zum Vortag. 8 neue
  Unit-Tests in `tests/test_LifeguardClock.html` decken Mittags-Stempel,
  Boundary-Edge-Cases (03:30 vs. 04:00), Monatswechsel zu Mitternacht,
  deaktivierte Boundary (=0) und ungültige Inputs ab.

### Geändert

- **`monthFromIso(iso)` entfernt** (`editor-app.js`): die buggy UTC-basierte
  Funktion wurde gelöscht. Alle 6 Aufrufer migriert auf `logicalMonthFromIso`.

### Tests

- **`tests/test_editor.html` Inline-Copies aktualisiert**: die "1:1 kopierten"
  Editor-Helper im Test-File wurden auf die neue Logik umgestellt — sonst hätten
  die Tests den alten (buggy) UTC-Slice gegen sich selbst getestet.

### Bekannte Einschränkungen (nicht in Scope)

- **`dashboard-app.js:entryLogicalDay`** hat eine eigene, funktional korrekte Kopie
  derselben Logik. Konsolidierung in einen geteilten Helper bleibt für ein
  späteres Release. (Dashboard zeigt schon den richtigen logischen Tag — also
  kein Bug.)
- **Bestehende Daten in falschen Monats-PIFs** werden durch die nächste
  Monatsbereinigung automatisch verschoben (Cross-Month-Move-Logik gibt es seit
  früheren Releases).

### Version

- `APP_VERSION` auf `'1.2.8'` gesetzt.
- `CACHE_NAME` auf `lgc-shell-v33` erhöht.

---

## [1.2.7] – 2026-05-22

### Hinzugefügt

- **Editor-Korrekturen propagieren über `updatedAt`** (`editor-app.js`, `lifeguardclock.js`):
  Wenn der Editor einen Eintrag in-place verändert (Zeitstempel/Typ/Aktion-Korrektur,
  Validierungs-Quickfixes), wird jetzt `entry.updatedAt = <ISO>` gesetzt. Tablets prüfen
  beim Cloud-Sync via `mergeUserEntries` zusätzlich zur ID auch `updatedAt` — Cloud-Version
  mit neuerem Timestamp ersetzt die lokale Kopie. Bisher: ID-Match → Cloud-Eintrag still
  ignoriert, Editor-Korrekturen kamen nie auf den Tablets an.

- **Monatsbereinigung mit automatischem Backup & Rollback** (`editor-app.js`):
  Vor dem Schreiben legt `runMonthCleanupCloud` ein Backup-Snapshot aller betroffenen
  PIFs unter `cleanup_backups/lgc_backup_YYYYMMDD_HHMMSS.json` an. Schlägt anschließend
  irgendein Schreibvorgang fehl (412, 5xx, Netzwerkfehler), wird automatisch der
  vorherige Stand wiederhergestellt: modifizierte PIFs per force-PUT, neu erstellte
  PIFs per DELETE. Toast unterscheidet zwischen sauberem Rollback und Teilfehlern
  (gibt im Fehlerfall den Backup-Dateinamen aus).

  Neue interne Helper: `markEntryUpdated(entry)` im Editor; `davPutJsonForce(...)` in
  beiden Files (für Rollback-Pfade, unconditional PUT ohne ETag-Prüfung).

### Geändert

- **`mergeUserEntries` nutzt Ref-Swap statt Object.assign** (`lifeguardclock.js`):
  Bei Eintrag-Replacement wird das alte Objekt im Array komplett durch das Cloud-Objekt
  ersetzt. Dadurch werden Felder, die im Cloud-Eintrag fehlen (z.B. `dauer_ms` nach
  einem Aktion-Wechsel von stop→start), auch lokal entfernt — keine Stale-Felder mehr.

### Tests

- 8 neue Tests in `tests/test_LifeguardClock.html` Suite `mergeUserEntries (updatedAt)`:
  Cloud-Update mit neuerem updatedAt, Status-quo-Fälle ohne updatedAt, idempotente
  Sync-Versuche, gemischte Szenarien (neu + updated + unverändert), Field-Deletion-Test.

### Version

- `APP_VERSION` auf `'1.2.7'` gesetzt.
- `CACHE_NAME` auf `lgc-shell-v32` erhöht.

---

## [1.2.6] – 2026-05-22

### Hinzugefügt

- **PIF-Schreibvorgänge mit ETag/If-Match konfliktfest** (`lifeguardclock.js`, `editor-app.js`):
  Alle Schreibzugriffe auf `lgc_pif_<userId>_<month>.json` nutzen jetzt WebDAV-ETags.
  Bei einem Schreibkonflikt (HTTP 412, anderes Gerät hat zwischen Read und Write geschrieben)
  wird automatisch neu gelesen, gemerged und der Schreibvorgang wiederholt (Standard-Sync
  und Editor-Add: max. 3 Versuche). Die Monatsbereinigung bricht dagegen beim ersten
  Konflikt sauber ab und zeigt einen Hinweis-Toast, damit kein gerade frisch
  geschriebener Stempel überschrieben wird.

  Neue interne Helfer: `davPutJsonWithEtag(url, content, etag, …)` (Low-Level-PUT mit
  `If-Match` bzw. `If-None-Match: *` bei neuen Dateien) und `pifPutWithMerge(url, mergeFn, …, opts)`
  (Read-Modify-Write mit Retry). 9 dedizierte Unit-Tests in `tests/test_LifeguardClock.html`.

### Geändert

- **`pushUserPif` meldet Lese-Fehler jetzt sichtbar** (`lifeguardclock.js`):
  Bisher wurde ein 5xx-Fehler beim PIF-Read still verschluckt und die Datei mit nur
  lokalen Einträgen überschrieben — bei transientem Server-Problem konnten dadurch
  bereits in der Cloud vorhandene Einträge verloren gehen. Jetzt wird der Fehler über
  `addCloudErr` protokolliert und der Schreibvorgang abgebrochen.

- **Editor-Add (`_saveEntriesToCloudPif`) dedupliziert nach ID** (`editor-app.js`):
  Bei einem Retry (oder versehentlichem Doppelklick) werden Einträge mit bereits in der
  Cloud vorhandener ID nicht mehr ein zweites Mal angehängt.

- **PIF-Cloud-JSON wird kompakt geschrieben** (kein `null, 2`-Pretty-Print mehr):
  Cloud-Dateigröße sinkt leicht. Lesbar bleibt es weiterhin durch JSON-Viewer / Browser-DevTools.

### Version

- `APP_VERSION` auf `'1.2.6'` gesetzt.
- `CACHE_NAME` auf `lgc-shell-v31` erhöht.

---

## [1.2.5] – 2026-05-21

### Behoben

- **„Meine Stunden" zeigte stillschweigend 0,0h bei HTTP 5xx Server-Fehlern**
  (`lifeguardclock.js`): `loadYearlyHoursFromCloud` setzte `reachedCloud=true` auf
  jede HTTP-Antwort — auch auf 503. Dadurch erhielt die UI ein leeres Entry-Array
  zurück, der Fallback griff nicht und es erschien kein Hinweis-Toast. Die Funktion
  unterscheidet jetzt zwischen 5xx-Server-Fehlern, 4xx (insb. 404 = kein PIF für
  diesen Monat) und Netzwerkfehlern. Bei vollständig fehlgeschlagener Cloud
  (nur 5xx oder Netzwerkfehler) wird wieder eine Exception geworfen → lokaler
  Fallback + sprechender Toast.

### Version

- `APP_VERSION` auf `'1.2.5'` gesetzt.
- `CACHE_NAME` auf `lgc-shell-v30` erhöht.

---

## [1.2.4] – 2026-05-21

### Behoben

- **„Meine Stunden" zeigte 0,0h obwohl Cloud-Daten vorhanden waren** (`lifeguardclock.js`):
  `computeHoursFromPIFs` filterte die PIF-Einträge zusätzlich nach `nutzer === currentUser.name`.
  Da die PIF-Datei über `lgc_pif_<userId>_<month>.json` bereits anhand der userId per User
  abgegrenzt ist, war dieser Namensfilter redundant. Bei jeder Abweichung (Umlauten,
  Whitespace, nachträgliche Umbenennung) wurden alle Einträge weggefiltert und es wurden
  durchgängig 0,0h angezeigt. Filter entfernt — die URL-basierte userId-Zuordnung reicht.

### Version

- `APP_VERSION` auf `'1.2.4'` gesetzt.
- `CACHE_NAME` auf `lgc-shell-v29` erhöht.

---

## [1.2.3] – 2026-05-21

### Neu

- **„Meine Stunden" zeigt kumulierte Jahresdaten aus der Cloud** (`lifeguardclock.js`):
  Die Stunden-Übersicht liest jetzt alle monatlichen PIF-Dateien des laufenden Kalenderjahres
  (Jan–aktueller Monat) aus der Cloud statt nur das lokale Log des aktuellen Monats. Damit
  werden Stempel von anderen Geräten korrekt erfasst.
  Das Overlay öffnet sofort mit Lade-Spinner; die Cloud-Daten werden asynchron nachgeladen.
  Laufende offene Sessions werden weiterhin live angezeigt (⏱ ●).
  Bei Netzwerkfehler oder fehlender Cloud-Konfiguration: Fallback auf lokale Daten mit Toast.
  Neue interne Funktionen: `computeHoursFromPIFs`, `loadYearlyHoursFromCloud`.

### Version

- `APP_VERSION` auf `'1.2.3'` gesetzt.
- `CACHE_NAME` auf `lgc-shell-v28` erhöht.

---

## [1.2.2] – 2026-05-21

### Behoben

- **Monatsbereinigung zeigt Vorschau vor dem Löschen** (`editor-app.js`, `editor.html`):
  `runMonthCleanupCloud` und `runMonthCleanupDirectory` zeigen jetzt vor dem Schreiben
  eine Bestätigungsabfrage mit der genauen Liste der zu löschenden Kurzstempel-Paare
  (Person, Typ, Datum, Uhrzeit, Dauer). Klick auf „Abbrechen" führt die Bereinigung nicht
  durch. Der Modal-Text nennt jetzt alle drei Aktionen explizit: Verschieben, Kurzpaar-
  Entfernung und Anwesenheits-Ergänzung.

- **Dashboard meldet ignorierte Stop-Einträge** (`dashboard-app.js`):
  `buildDB` zählt Stop-Einträge ohne passenden Start auf demselben logischen Tag.
  Nach dem Laden erscheint ein Toast, wenn solche Einträge ignoriert wurden
  („X Stop-Einträge ohne Start ignoriert – bitte im Editor prüfen.").

- **Kein irreführender „N Personen hinzugefügt"-Toast** (`editor-app.js`):
  Der synchrone Toast nach dem Add-Dialog bei mehreren Personen wurde entfernt.
  Er erschien bevor die Cloud-PUTs abgeschlossen waren und konnte darauffolgende
  Einzel-Toasts (Success/Error) überdecken.

- **Dashboard zeigt Hinweis bei nicht ladbarer Typ-Konfiguration** (`dashboard-app.js`):
  Schlägt das Laden von `lgc_types.json` mit einem Netzwerk- oder Parse-Fehler fehl,
  wird jetzt ein Toast angezeigt statt still auf alte localStorage-Typen zurückzufallen.

### Version

- `APP_VERSION` auf `'1.2.2'` gesetzt.
- `CACHE_NAME` auf `lgc-shell-v27` erhöht.

---

## [1.2.1] – 2026-05-21

### Behoben

- **„Alle prüfen" schreibt nicht mehr automatisch in die Cloud** (`editor-app.js`):
  Der automatische Cleanup-Schritt (Entfernen von Kurzpaaren < 15 min und Orphan-Stops)
  vor dem Anzeigen der Validation-Cards wurde entfernt. `short-pair`- und `orphan-stop`-Einträge
  erscheinen jetzt als normale Validation-Cards — der User entscheidet pro Eintrag, ob er
  gelöscht oder korrigiert wird. Verhindert unbeabsichtigte Datenverluste.

- **Success-Toast bei Mehrpersonen-Stempelung** (`editor-app.js`): Wenn `addPair` oder
  `addSingle` einen Eintrag in eine fremde PIF-Datei schreibt, erscheint jetzt eine
  Bestätigungsmeldung (`"Paar für … in …-PIF gespeichert"`). Vorher gab es nur eine
  Fehlermeldung — bei Erfolg blieb das Feedback aus.

### Geändert

- **Dashboard lädt Typ-Konfiguration frisch aus der Cloud** (`dashboard-app.js`):
  `_doCloudLoad` holt `lgc_types.json` direkt beim Cloud-Laden und baut `CFG_TYPE_MAP` neu
  auf. Vorher wurde nur `localStorage.lgc_type_config` (gesetzt von LifeguardClock.html)
  verwendet — auf Geräten ohne gestartete Hauptapp fehlten Labels und Farben.

- **Service Worker cached jetzt alle App-HTML-Dateien** (`sw.js`):
  `admin.html`, `dashboard.html` und `editor.html` wurden in `APP_SHELL` aufgenommen —
  alle vier HTML-Seiten sind nun offline verfügbar. `CACHE_NAME` auf `lgc-shell-v26` erhöht.

### Version

- `APP_VERSION` auf `'1.2.1'` gesetzt.

---

## [1.2.0] – 2026-05-21

### Behoben

- **Multi-Person-Stempelung im Editor schreibt jetzt korrekt in die jeweilige PIF-Datei**
  (`editor-app.js`): `addPair` und `addSingle` haben einen PIF-Routing-Guard. Bei
  Stempelung für eine andere Person als die geladene wird direkt in deren PIF geschrieben.
  Der Vergleich `nutzer !== logData.userId` wurde gegen `nutzerToUserId(nutzer) !== logData.userId`
  ersetzt, weil `nutzer` Display-Name (`Martin Kammler`) und `userId` lowercase
  (`martin_kammler`) ist und sie nie direkt gleich sind.

- **Browser-Cache hält keine veralteten Cloud-Daten mehr fest**: `cache: 'no-store'`
  zu allen GET-/PROPFIND-Fetches gegen Nextcloud hinzugefügt in `editor-app.js` (6),
  `dashboard-app.js` (2), `admin-app.js` (11) und `lifeguardclock.js` (3). Vorher
  konnte der Browser eine alte (z. B. leere) PIF-Antwort liefern, sodass das
  Dashboard oder der Editor falsche Daten anzeigte und beim Speichern
  überschrieb.

- **Editor zeigt nach „Alle prüfen" auch beim Datei-Laden wieder die Tabelle**
  (`editor-app.js`): `renderAll()` versteckt jetzt das Validation-Panel beim Wechsel
  auf Tabelle/Timeline. `loadFromCloud` / `loadFile` / `newFile` setzen `activeTab`
  zurück auf `'table'` und aktualisieren den Tab-Button-State.

- **`loadFile` erkennt PIF-Dateien beim Drag-and-Drop** (`editor-app.js`):
  `cloudIsPIF = isPIF` statt fest `false` setzen.

### Geändert

- **`nutzerToUserId(name)` neu in `editor-app.js`**: Mapping Display-Name → userId
  über `localStorage.lgc_users` (kanonische Quelle aus `lgc_users.json`), Fallback
  `CONFIG.defaultUsers`, sonst deterministische Transformation
  (lowercase + ä→ae/ö→oe/ü→ue/ß→ss + Spaces→`_`).

- **`refreshUsersFromCloud()` neu in `editor-app.js`**: Holt `lgc_users.json` aus
  Cloud und cached in `localStorage`. Wird beim Datei-Laden und bei „Alle prüfen"
  automatisch ausgeführt.

- **`getKnownPersons()` (`editor-app.js`)**: Nutzt jetzt `loadKnownUsers()` statt
  nur `CONFIG.defaultUsers`. Damit sieht der Editor alle 22 in `lgc_users.json`
  hinterlegten Personen statt nur die aus `config.js`.

- **Dashboard-Kalender** (`dashboard.html`, `dashboard-app.js`): `cal-spacer`
  (Leertage am Monatsanfang) entfernt — der Kalender startet jetzt direkt mit dem
  1. des Monats.

### Tests

- **Suite 18 + 19** (`tests/test_editor.html`): Komplett überarbeitet, testen
  jetzt das realistische Produktions-Szenario mit lowercase userId
  (`anna_mueller`) und Display-Name nutzer (`Anna Müller`). Suite 18 hat
  7 Tests (inkl. Fallback-Transformation für `Bärbel Pößler` → `baerbel_poessler`),
  Suite 19 hat 5 Tests. Setup nutzt `localStorage.lgc_users`.

### Service Worker

- Cache-Version auf `lgc-shell-v25` erhöht.

### Version

- `APP_VERSION` auf `'1.2.0'` gesetzt.

---

## [1.1.5] – 2026-05-13

### Geändert

- **Kurzstempel-Schwellwert** (`lifeguardclock.js`, `editor-app.js`): Schwellwert für
  `removeShortPairs` von 2 Minuten auf 15 Minuten erhöht. Stempel-Paare unter 15 Minuten
  Dauer werden beim manuellen Cleanup entfernt. Der Vergleich ist jetzt exklusiv (`< maxMs`
  statt `<= maxMs`), d. h. exakt 15-minütige Dienste bleiben erhalten.
  Konstante umbenannt: `PHANTOM_PAIR_MS` → `MIN_PAIR_DURATION_MS`.
  Meldungen: „Phantom-Eintrag" → „Kurzstempel-Eintrag".

- **`compareLogEntries`** (`lifeguardclock.js`): Sortierung primär nach Zeitstempel,
  sekundär nach ID. Damit werden nachträglich erstellte frühere Einträge korrekt eingeordnet
  und `rebuildStateFromLog` liefert den tatsächlich letzten Eintrag.

- **`pushUserPif`** (`lifeguardclock.js`): Nimmt jetzt `month`-Parameter an (default:
  aktueller Monat). Gibt Boolean zurück (`true` = Erfolg). Fehler werden per `addCloudErr`
  sichtbar gemacht. PIF-Einträge werden nicht mehr vor dem PUT durch `removeShortPairs`
  gefiltert — der Cleanup erfolgt ausschließlich manuell über den Editor.

- **`addEntry`** (`lifeguardclock.js`): Übergibt den korrekten Monat aus `targetLogKey`
  an `pushUserPif`, damit nachträgliche Einträge in den richtigen PIF-Monat gepusht werden.

- **`mergeUserEntries`** (`lifeguardclock.js`): Entfernt Kurzpaare nicht mehr automatisch
  beim Cloud-Merge. ID-Vergleich auf `String(e.id)` normalisiert. Sortierung per
  `compareLogEntries`.

- **`rebuildStateFromLog`** (`lifeguardclock.js`): Einträge werden vor der State-Auswertung
  nach Zeitstempel sortiert.

- **`safeShutdown`** (`lifeguardclock.js`): Zeigt `⚠ Lokal gespeichert - Cloud-Sync
  teilweise fehlgeschlagen`, wenn mindestens ein PIF-Push fehlschlägt.

- **`logStartDate` in Geräte-Config-Export** (`lifeguardclock.js`): Das Feld `logStartDate`
  wird nun in `DEVICE_FIELDS` von `pushConfigToCloud` exportiert und per Cloud-Device-Config
  verteilt.

### Tests

- **Suite 38** umbenannt: „Phantom-Cleanup" → „Kurzstempel-Cleanup". Zeitgrenzen auf
  15 Minuten angepasst (Paar < 15 min wird entfernt, Paar ≥ 15 min bleibt).
- **`_pifPushCalls`**: Stub speichert jetzt `{ userId, month }` statt plain userId.
  Alle Assertions entsprechend auf `.some(c => c.userId === ...)` aktualisiert.
- Neuer Test: `addEntry pusht PIF für targetLogKey-Monat` (Suite 31).
- Neuer Test: `nachträglich erstellte frühere Einträge verfälschen offenen Start nicht`
  (Suite 30).
- Neue Tests für `logStartDate` in Cloud-Config-Overlay und -Export (Suite 27/28).
- Roundtrip-Test um `logStartDate` erweitert.

### Service Worker

- Cache-Version auf `lgc-shell-v24` erhöht.

### Version

- `APP_VERSION` auf `'1.1.5'` gesetzt.

---

## [1.1.4] – 2026-05-13

### Neu

- **`logStartDate`-Cutoff** (`lifeguardclock.js`, `config.example.js`): Optionales
  Konfigurationsfeld `logStartDate: 'YYYY-MM-DD'`. Beim App-Start werden alle
  `lgc_log_*`-Einträge vor diesem Datum aus dem localStorage gelöscht. In `pushUserPif`
  und `mergeUserEntries` werden Einträge vor dem Cutoff ebenfalls herausgefiltert. Damit
  verschwinden Test-Phase-Artefakte permanent von jedem Gerät nach dem nächsten Seitenaufruf.
  Das Feld wird per Cloud-Device-Config (`lgc_config_<deviceId>.json`) verteilt und ist
  jetzt in `DEVICE_FIELDS` aufgenommen.

- **Phantom-Paar-Cleanup** (`lifeguardclock.js`, `editor-app.js`): Neue Funktion
  `removeShortPairs(entries, maxMs)` entfernt Start-Stop-Paare mit einer Dauer ≤ 2 Minuten.
  Wird in `pushUserPif` (vor PUT) und `mergeUserEntries` (vor `saveLog`) angewendet —
  autoStart-getriggerte Phantom-Paare akkumulieren sich nicht mehr in Cloud-PIF oder
  lokalem Log.
  Im Editor: Monate-Button und „Alle prüfen" entfernen Kurzpaare und Orphan-Stops
  automatisch aus allen PIFs und speichern die bereinigten Versionen.

- **Suite 38** (`test_LifeguardClock.html`): 5 Tests für `removeShortPairs`
  (leere Eingabe, Paar ≤ 2 min, Paar > 2 min, 0-ms-Paar, zwei Nutzer).

### Service Worker

- Cache-Version auf `lgc-shell-v23` erhöht.

### Version

- `APP_VERSION` auf `'1.1.4'` gesetzt.

---

## [1.1.3] – 2026-05-13

### Behoben

- **Erster Tap nach Gerät-Wake geht zur PIN-Eingabe** (`lifeguardclock.js`): Nach dem
  Aufwachen aus dem OS-Schlaf feuerte der aufgeschobene Screensaver-`setTimeout` sofort,
  zeigte den Screensaver und verbrauchte den ersten Tap zum Dismissal. `stopSsTimer()` wird
  jetzt im `visibilitychange → visible`-Handler aufgerufen, der synchron vor den deferred
  Timer-Callbacks läuft — der Tap landet direkt auf der PIN-Tastatur.

### Service Worker

- Cache-Version auf `lgc-shell-v22` erhöht.

### Version

- `APP_VERSION` auf `'1.1.3'` gesetzt.

---

## [1.1.2] – 2026-05-13

### Neu

- **Periodischer Hintergrund-PIF-Sync** (`lifeguardclock.js`): `startBackgroundPifSync()` startet
  beim App-Start (nach 4 s) einen `setInterval`-Timer (5 Minuten). `_runBackgroundPifSync()` ruft
  `fetchUserPif()` sequentiell für alle Nutzer auf und hält `lgc_state` aktuell, ohne dass ein
  PIN-Login nötig ist. Ein Concurrency-Flag (`_bgPifSyncRunning`) verhindert parallele Läufe.
  Ergebnis: Ein auf dem Smartphone beendeter Stempel wird spätestens nach 5 Minuten auf dem
  Tablet registriert — auch wenn kein Nutzer eingeloggt ist.

- **Suite 37** (`test_LifeguardClock.html`): 3 Tests für `_runBackgroundPifSync`
  (alle User aufgerufen wenn Cloud konfiguriert; kein Aufruf ohne Cloud; Flag blockiert
  gleichzeitige Ausführung).

### Service Worker

- Cache-Version auf `lgc-shell-v21` erhöht (erzwingt Update auf allen installierten PWAs).

### Version

- `APP_VERSION` auf `'1.1.2'` gesetzt.

---

## [1.1.1] – 2026-05-12

### Behoben

- **Toast verschwindet nicht auf Smartphones** (`LifeguardClock.html`): `translateY(90px)` war bei
  mehrzeiligen Toasts auf schmalen Displays zu gering — der Toast blieb teilweise sichtbar.
  Erhöht auf `translateY(150px)`. Zusätzlich `opacity 0/1`-Übergang ergänzt als Fallback für
  iOS Safari, das `position: fixed`-Transitions beim Viewport-Resize abbricht.

### Neu (Editor)

- **Anwesenheit automatisch beim Paar-Hinzufügen** (`editor-app.js`): Wird über „Paar hinzufügen"
  ein Dienst-Typ mit `autoStartKeys: ['anwesenheit']` (Wachdienst, San, Ausbildung, Helfer)
  eingetragen, erzeugt der Editor im Hintergrund automatisch ein passendes Anwesenheits-Paar —
  sofern kein abdeckendes Anwesenheits-Fenster bereits vorhanden ist. Gilt auch beim Schreiben
  in einen anderen Monats-PIF.

- **🗂 Monate-Button** (`editor.html`, `editor-app.js`): Neuer Button in der Editor-Werkzeugleiste.
  Liest bei Cloud- oder Verzeichnis-Betrieb alle PIF-Dateien ein und führt zwei Prüfungen durch:
  1. **Monats-Bereinigung**: Einträge, deren Zeitstempel nicht zum Dateimonat passen, werden in
     die korrekte Monats-PIF verschoben (neue Datei wird erstellt falls nötig).
  2. **Anwesenheits-Lücken**: Jedes vollständige Dienst-Paar (Wachdienst, San, Ausbildung, Helfer)
     wird auf Anwesenheits-Abdeckung geprüft. Fehlt ein abdeckendes Anwesenheits-Fenster, wird
     es automatisch ergänzt. Überlappende Dienst-Paare desselben Nutzers erhalten nur einen
     gemeinsamen Block.
  Toast-Meldung zeigt z. B. „3 Einträge verschoben, 2 Anwesenheits-Blöcke ergänzt ✓".

### Service Worker

- Cache-Version auf `lgc-shell-v20` erhöht (erzwingt Update auf allen installierten PWAs).

### Version

- `APP_VERSION` auf `'1.1.1'` gesetzt.

---

## [1.1.0] – 2026-05-12

### Behoben (Datenkonsistenz – Sprint 1 & 2)

- **State-Rebuild nach PIF-Merge** (`lifeguardclock.js`, `rebuildStateFromLog`): Nach jedem
  Cloud-PIF-Merge wird `lgc_state` für den Nutzer aus dem zusammengeführten Log neu aufgebaut.
  Verhindert, dass das Dashboard auf Gerät B „Inaktiv" zeigt, obwohl laut Log ein offener Start
  von Gerät A vorhanden ist.

- **Auto-Stops in PIF** (`lifeguardclock.js`): Alle 6 Auto-Stop-Pfade (`checkZeitfensterEnd`,
  `checkTimeLimits`, `checkDayBoundary`, `stopAllActiveSessions`, `logAllActiveSessions`,
  `stopUserSessions`) schreiben jetzt über `addEntry()`, das `pushUserPif()` aufruft. Auto-Stops
  fehlen nicht mehr in der Cloud-PIF.

- **PIF-Push bei Netzwerkrückkehr** (`lifeguardclock.js`): Im `online`-Handler werden PIFs für
  alle Nutzer nachgeschoben, die lokal Einträge haben. Offline erzeugte Stempel landen zuverlässig
  in der Cloud.

- **Zeitfenster-Timestamp** (`lifeguardclock.js`, `checkZeitfensterEnd`, `zeitfensterEndTs`):
  Auto-Stop beim Zeitfenster-Ende verwendet jetzt den exakten Endzeitpunkt des Zeitfensters
  statt dem Erkennungszeitpunkt (`new Date().toISOString()`). Wacht das Tablet nach dem Fenster
  auf, landet der Stop trotzdem korrekt auf 21:00 statt 21:37.

- **Monatsgrenze-Stop im richtigen Log** (`lifeguardclock.js`, `checkDayBoundary`,
  `findLogKeyForOpenStart`): Der Auto-Stop bei Tageswechsel wird jetzt in denselben Monats-Log
  geschrieben, in dem der offene Start liegt. Zuvor landete der Stop eines 31.05.-Starts
  in `lgc_log_2026-06`, was den Mai-Log mit offener Sitzung hinterließ.

- **Cooldown ab echtem Stop-Zeitpunkt** (`lifeguardclock.js`, `checkTimeLimits`): Cooldown wird
  jetzt von `stopTs` (= `startMs + maxDurationMs`) berechnet, nicht vom Erkennungszeitpunkt.
  Schläft das Tablet 30 Minuten nach dem Limit ein, beginnt die Pause trotzdem zum richtigen
  Zeitpunkt.

- **Null-Dauer-Dubletten verhindert** (`checkZeitfensterEnd`, `checkDayBoundary`): Ist im Log
  kein offener Start vorhanden, wird kein Stop-Eintrag mehr geschrieben. Veralteter State wird
  still bereinigt (`state[key] = false`).

### Neu

- **`prevLogKey()`** (`lifeguardclock.js`): Extrahierte Hilfsfunktion für den Vormonat-Log-Key.
  `getPrevLog()`, `findLogKeyForOpenStart()` und `saveLogForKey()` nutzen sie einheitlich.

- **`saveLogForKey(key, log)`** (`lifeguardclock.js`): Primitive Basis für `saveLog()` und
  `addEntry()` mit optionalem `targetLogKey`-Parameter. Ermöglicht gezieltes Schreiben in
  Vormonat-Logs.

- **`findLogKeyForOpenStart(userName, logType)`** (`lifeguardclock.js`): Sucht im aktuellen und
  Vormonat-Log nach dem offenen Start-Eintrag und gibt dessen Log-Key zurück.

- **`zeitfensterEndTs(type)`** (`lifeguardclock.js`): Berechnet den Zeitfenster-Ende-Zeitstempel
  als immer vergangenen Wert (subtrahiert ggf. einen Tag).

### Geändert (UX – Sprint 3)

- **Shutdown-Screen Sync-Status** (`lifeguardclock.js`, `LifeguardClock.html`): `safeShutdown()`
  ist jetzt async. Nach dem Stoppen aller Sitzungen werden PIFs für alle zuvor aktiven Nutzer
  gepusht. Der Shutdown-Screen zeigt „Synchronisiere …" → „✓ Cloud-Sync abgeschlossen"
  (oder „Stempeldaten lokal gespeichert" wenn kein Cloud-Sync konfiguriert).

- **Cloud-Übernahme-Meldung** (`lifeguardclock.js`, `fetchUserPif`): Wird nach einem PIF-Merge
  ein Typ für den eingeloggten Nutzer neu aktiv, erscheint ein Toast „Aktiver Stempelstand aus
  Cloud übernommen".

- **Kiosk-Modus konfigurierbar** (`lifeguardclock.js`, `KIOSK_MODE`): Tastaturkürzel-Blocker
  (F5/F12/Ctrl+R …), Kontextmenü, Popstate-Guard, Drag/Select und Orientierungssperre werden
  nur noch aktiviert wenn `CONFIG.kioskMode !== false && !IS_PROXY`. Im Proxy-/Entwicklungsmodus
  bleiben Entwicklerwerkzeuge erreichbar.

- **„Neue Schicht" statt „Verlängern"** (`lifeguardclock.js`): Der Button zum Neustarten einer
  aktiven Session mit `maxDurationMs` heißt jetzt „Neue Schicht" — beschreibt fachlich korrekt,
  dass eine neue Zeitscheibe begonnen wird.

- **Toasts statt `alert()` in Editor und Dashboard** (`editor-app.js`, `editor.html`,
  `dashboard-app.js`, `dashboard.html`): Alle 21 nativen `alert()`-Aufrufe durch nicht-
  blockierende Toast-Meldungen ersetzt. Toast-CSS und `<div id="toast">` in beiden HTML-Dateien
  ergänzt. `editor-app.js` hatte `showToast()` bereits als `alert()`-Wrapper — jetzt echte
  DOM-Implementierung.

### Tests (Sprint 1–3)

- **Suite 30** (`test_LifeguardClock.html`): 6 Tests für `rebuildStateFromLog`
  (offener Start → true, abgeschlossenes Paar → false, leerer Log → alles false,
  Cooldown erhalten, zwei Typen aktiv, unbekannte userId).

- **Suite 31**: 4 Tests Auto-Stop → `pushUserPif` (`checkTimeLimits`, `checkZeitfensterEnd`,
  `checkDayBoundary` rufen `pushUserPif` auf; staler State → kein Push).

- **Suite 32**: 4 Tests `findLogKeyForOpenStart` (aktueller Log, Vormonat-Log, letzter Stop → null,
  kein Eintrag → null).

- **Suite 33**: 2 Tests `zeitfensterEndTs` (Fenster-Ende in Vergangenheit → heute, in Zukunft → gestern).

- **Suite 34**: 2 Tests `checkDayBoundary` Monatsgrenze (Stop in Vormonat-Log; staler State →
  State bereinigt, kein Stop).

- **Suite 35**: 1 Test `checkZeitfensterEnd` staler State (kein Stop-Eintrag ohne offenen Start).

- **Suite 36**: 1 Test `checkTimeLimits` Cooldown-Timing (Cooldown endet vor `now + cooldownMs`).

- Stubs `calcDurationMs`, `getTypeStartMs` durchsuchen jetzt beide Logs (aktuell + Vormonat).

### Service Worker

- Cache-Version auf `lgc-shell-v19` erhöht (erzwingt Update auf allen installierten PWAs).

### Version

- `APP_VERSION` auf `'1.1.0'` gesetzt.

---

## [1.0.3] – 2026-05-12

### Geändert

- **PIF als kanonische Datenquelle** (`dashboard-app.js`): Dashboard lädt nur noch
  `lgc_pif_*`-Dateien aus der Cloud; Geräte-Logs sind reines Backup und werden nicht mehr
  geladen. `buildDB` merged alle Tageseinträge aller Quellen bevor Start/Stop-Paare gebildet
  werden (`allByDay`-Merge). Stop-Einträge ohne passenden Start auf demselben logischen Tag
  werden ignoriert (verhindert fehlerhafte Dauern durch verwaiste Auto-Stops).

- **`pushUserPif` – merge-basierter Push** (`lifeguardclock.js`): Statt blindem Überschreiben
  liest `pushUserPif` die bestehende PIF zuerst aus der Cloud und merged: Cloud-Einträge
  bleiben erhalten (schützt manuell nachgetragene Stopps), lokale Nicht-Auto-Einträge werden
  ergänzt. Auto-Stops (Zeitfenster-Ende, `maxDurationMs`) werden nur eingefügt, wenn kein
  anderer Stop für die Session vorhanden ist — weder echt noch bereits gepushter Auto-Stop.

- **Konsolidierung** (`admin-app.js`): Auto-Stops aus Geräte-Logs werden nun bedingt
  übernommen — nur wenn kein Stop für die betreffende Session in den gemergten PIF-Einträgen
  existiert. Einträge vor dem 08.05.2026 (erster realer Stempeltag) werden übersprungen.

- **Editor: Einzeleinträge** (`editor-app.js`, `editor.html`): Neuer Modus „Einzeleintrag"
  im Add-Modal ermöglicht das Nachtragen eines einzelnen Start- oder Stop-Eintrags. Bei
  Stop-Einträgen wird `dauer_ms` automatisch aus dem letzten passenden Start berechnet.

- **Validierung: Auto-Stops ausgeblendet** (`editor-app.js`): `fetchAndValidate` filtert
  Auto-Stop-Einträge vor der Normalisierung heraus — verwaiste Auto-Stops erzeugen keine
  „Stop ohne Start"-Issues mehr.

### Behoben

- **Veraltete `dauer_ms` aus Auto-Stops** (`dashboard-app.js`): Ein Stop-Eintrag mit
  `dauer_ms > 0` aber ohne gepaarten Start wurde gezählt. Fix: Duration wird ausschließlich
  aus Timestamps berechnet, nur wenn `openStart` vorhanden ist.

### Service Worker

- Cache-Version auf `lgc-shell-v18` erhöht (erzwingt Update auf allen installierten PWAs).

### Version

- `APP_VERSION` auf `'1.0.3'` gesetzt.

---

## [1.0.2] – 2026-05-11

### Hinzugefügt
- **Editor: „☁ Alle prüfen"** — Neuer Button lädt alle PIF-Dateien der letzten zwei Monate,
  erkennt vier Issue-Typen und zeigt Quick-Fix-Cards mit direktem Cloud-Speichern an:
  - *Vergessen auszustempeln* (open-start): Stop-Zeit eingeben und speichern; mit Checkbox für
    verknüpfte Anwesenheit (abgeleitet aus `autoStartKeys` in `lgc_types.json`)
  - *Stop ohne Start* (orphan-stop): Start-Zeit nachträglich eintragen
  - *Doppelt eingestempelt* (double-start): einen der beiden Starts löschen
  - *Verdächtig kurze Dauer* (<15 min, short-pair): Zeiten korrigieren oder Paar löschen
  - Überspringen-Funktion: Issue bleibt ausgegraut sichtbar, erscheint beim nächsten Scan wieder

### Geändert
- **Service Worker**: Cache-Version auf `lgc-shell-v17` erhöht — erzwingt Update auf allen
  installierten PWAs (editor-app.js hat sich geändert)
- **`APP_VERSION`**: auf `'1.0.2'` gesetzt

### Tests
- **`test_editor.html`**: Suite 13 (buildValidationIssues), Suite 14 (getLinkedIssues),
  Suite 15 (Fix-Mutationsfunktionen) — 50+ neue Assertions

---

## [1.0.1] – 2026-05-10

### Behoben

- **Verwaister Auto-Stop im Dashboard** (`dashboard-app.js`): Ein Stop-Eintrag mit `dauer_ms` wurde im Dashboard gezählt, auch wenn kein passender Start auf demselben logischen Tag existierte. Ursache war ein fehlerhafter Auto-Stop an der Tagesgrenze, den das Gerät erzeugte weil es einen manuellen Stop (nur in der PIF-Datei vorhanden) nicht kannte — der Auto-Stop landete auf dem nächsten logischen Tag ohne Start und blähte die angezeigte Dauer auf (Symptom: Uwe Schönfeld mit 11 h am 10.05.). Fix: verwaiste Stop-Einträge werden in `buildDB` übersprungen (`if (!openStart) continue`)

### Geändert

- **Service Worker**: Cache-Version auf `lgc-shell-v16` erhöht — erzwingt Update auf allen installierten PWAs (v15 war bereits auf manchen Geräten ausgerollt)
- **`APP_VERSION`**: auf `'1.0.1'` gesetzt — Splash Screen zeigt korrekte Version

### Tests

- **`test_dashboard.html`**: `buildDB`-Stub durch echte Produktions-Implementierung ersetzt (Start/Stop-Pairing, Timestamp-Fallback); `makeLog` berechnet jetzt echte Startzeitstempel; Suiten 5, 13, 14 auf paired Start/Stop umgestellt; Suite 15 neu: 5 Regressionsfälle für den Auto-Stop-Bug
- **`test_sw.html`**: CACHE_NAME auf `lgc-shell-v16` aktualisiert

### Hinweis

Der v1.0-Tag enthielt `lgc-shell-v14` (der SW-Bump auf v15 wurde nach dem Tag-Setzen committed). v1.0.1 bereinigt das mit v16.

---

## [1.0] – 2026-05-08

### Hinzugefügt

- **Protokoll-Konsolidierung** (`admin.html` + `admin-app.js`): Neue Karte „📋 Protokoll-Konsolidierung" im Admin-Tab „Geräte" — liest alle Gerätedateien (`lgc_*_YYYY-MM-DD.json`) aus der Cloud und ergänzt fehlende Einträge in den Nutzer-PIF-Dateien (`lgc_pif_<userId>_YYYY-MM.json`). Bestehende Einträge werden nicht überschrieben. Läuft außerdem automatisch beim Laden der Nutzerliste im Hintergrund (`console.debug`-Ausgabe); manuell auslösbar per Button mit Live-Protokoll
- **PIN-gesetzt-Badge** in `admin.html`: Zeigt grünes „✓ PIN gesetzt"-Badge in der Nutzer-Tabelle an, wenn ein Nutzer bereits einen PIN-Hash (Salt) hat — sofort erkennbar ob Erst-Login noch aussteht

### Geändert

- **Robuste Eintrags-Deduplizierung** (`lifeguardclock.js`, `dashboard-app.js`): `normalizeImportedEntries()` / `takeUniqueImportedEntries()` vergeben Einträgen ohne `id` einen deterministischen Fallback-Schlüssel (`fallback:<content-hash>:<index>`) — verhindert Datenverlust und Doppelzählung bei Legacy-Einträgen ohne ID in allen Import- und Merge-Pfaden
- **Logische Tagesgrenze im Dashboard** (`dashboard-app.js`): `entryLogicalDay()` berücksichtigt `dayBoundaryHour` — Einträge vor 04:00 Uhr werden dem Vortag zugeordnet (wie in LifeguardClock.html); betrifft Datei-Import und Cloud-Laden für PIF- und Gerätedateien
- **admin-server.bat**: `cd /d "%~dp0"` am Anfang — Server startet korrekt auch wenn das BAT-File aus einem anderen Verzeichnis aufgerufen wird

### Behoben

- **`pushUserPif` schreibt nur heutige Einträge** (`lifeguardclock.js`): Filter `startsWith(day)` schrieb nur Einträge des aktuellen Tages in die monatliche PIF-Datei — korrigiert auf `startsWith(month)`; beim Ausstempeln in einem anderen Gerät wurden so die früheren Einträge des Monats nicht mitgeführt
- **`compareLogEntries`** (`lifeguardclock.js`): Neue Sortierfunktion für `mergeUserEntries` — sortiert zuerst nach numerischer ID, dann nach Zeitstempel, dann lexikografisch; verhindert Inkonsistenzen beim Mischen lokaler und Cloud-Einträge ohne numerische IDs
- **`restoreFromCloud` Eintrags-Normalisierung** (`lifeguardclock.js`): Wiederhergestellte Backup-Einträge werden vor dem Speichern normalisiert — Einträge ohne ID erhalten Fallback-Schlüssel, Backup-Anzahl im Toast zeigt tatsächliche Entry-Anzahl nach Normalisierung

### Tests

- Bestehende Test-Suites 34–43 unverändert gültig; Änderungen an `mergeUserEntries` und `normalizeImportedEntries` durch Suite 34 abgedeckt

---

## [0.9] – 2026-03-23

### Hinzugefügt

- **Sonderevents / `lgc_events.json`**: Neues Cloud-Dokument für tagesbasierte Zeitfenster-Overrides — Admin legt Events mit Datum, Label und Typ-Zeitfenstern an; Stempeluhr lädt beim Cloud-Sync das aktive Event für heute und wendet dessen Zeitfenster mit höchster Priorität an (Event > localStorage-Override > Typ-Default > globaler Default)
- **Event-Badge im Dashboard-Header**: Kleines `📅`-Symbol rechts der Uhrzeit zeigt an, wenn heute ein Sonderevent aktiv ist (Tooltip: Event-Label); wird per `updateEventBanner()` bei jedem Sync aktualisiert
- **Events-Verwaltung in admin.html**: Neue Karte „Sonderzeiten-Events" im Tab „Typen & Sonderzeiten" — vollständiges CRUD (Anlegen, Bearbeiten, Löschen) mit Datum-Picker und Typ-spezifischen Start-/End-Zeiten für alle konfigurierten Typen; Duplikat-Schutz (max. 1 Event pro Tag)
- **Admin Tab-Navigation**: admin.html in 4 Tabs reorganisiert: „☁ Cloud & QR", „👥 Mitglieder", „🏷 Typen & Sonderzeiten", „📱 Geräte" — Tab-Zustand wird in localStorage gespeichert und beim Reload wiederhergestellt
- **Desktop-Layout (IS_DESKTOP)**: Stempelkacheln werden auf Nicht-Touch-Geräten mit ≥ 1024 px Bildschirmbreite automatisch nebeneinander angezeigt (max. 3 pro Reihe, 300 px Höhe) — unabhängig von der Zugriffs-URL (nicht mehr nur auf `localhost`)
- **Typen-Fallback aus `config.js`**: Wenn `lgc_types.json` in der Cloud noch nicht existiert (HTTP 404), werden die Typen aus `CONFIG.types` automatisch vorbefüllt — einmaliges „In Cloud speichern" genügt zur Erstanlage; gilt für Auto-Load beim Start und für den manuellen „Typen laden"-Button

### Geändert

- **10 Farben vollständig**: `orange`, `cyan`, `pink`, `lime` jetzt in allen vier relevanten Stellen konsistent: `VALID_COLORS`, `varMap` (CSS-Variablen in Kacheln), `colorToThClass` (Stunden-Übersicht), `.ov-th-*`-CSS-Klassen
- **Service Worker**: Cache-Version auf `lgc-shell-v13` erhöht — erzwingt Update auf allen installierten PWAs

### Behoben

- **Admin-Karten beim Start zugeklappt**: Cloud- und Typen-Karten in admin.html wurden beim Start mit zugeklappter Karte aber offenem Icon angezeigt (doppeltes `class`-Attribut im HTML); Typen-Karte startet jetzt korrekt offen
- **Auto-Load Typen fehlerfrei**: Netzwerkfehler beim automatischen Typen-Laden beim Start werden jetzt als Toast angezeigt statt silent ignoriert; `btn-types-save` wird beim Auto-Load korrekt aktiviert

### Tests

- **`test_LifeguardClock.html`**: Suite 38 `ACTIVE_EVENT Zeitfenster-Override` (5 Fälle); Suite 39 `normalizeType/VALID_COLORS alle 10 Farben` (16 Fälle inkl. Per-Farbe-Loop); Suite 40 `colorToThClass/varMap Vollständigkeit` (23 Fälle inkl. Per-Farbe-Loops)
- **`test_admin.html`**: `assertNull`/`assertNotNull`-Hilfsfunktionen ergänzt; Suite 7 `Events – Datum-Matching` (5 Fälle); Suite 8 `Events – Duplikat-Schutz` (5 Fälle)
- **`test_sw.html`**: CACHE_NAME auf `lgc-shell-v13` aktualisiert

---

## [0.9.1] – 2026-03-23

### Sicherheitsfixes (Security-Review v0.9)

- **QR-Bootstrap Bestätigungsdialog** (Issue 1): Gescannter `lgc://cloud?`-QR-Code wird nicht mehr blind übernommen — neues Overlay zeigt Server-URL und Benutzernamen, Nutzer muss explizit bestätigen; `escHtml()` schützt die Anzeige
- **Rate-Limit PIN + Admin-Passwort** (Issue 3): 3 aufeinanderfolgende Fehlversuche lösen eine 5-Minuten-Sperre aus; Fehlermeldung zeigt verbleibende Versuche bzw. Restdauer; Zähler wird bei Erfolg zurückgesetzt; gilt sowohl für den PIN-Keypad als auch für den Admin-Passwort-Dialog
- **CSS-Kontext-Injection `t.color`** (Issue 5): `safeColor()`-Whitelist in `admin-app.js` prüft alle 10 erlaubten CSS-Farbnamen; unbekannte Werte werden auf `'blue'` zurückgesetzt
- **Nutzerdrift / Tombstone** (Issue 6): `removedIds`-Array in `lgc_users.json` verhindert, dass vom Admin gelöschte Nutzer auf anderen Geräten wieder auftauchen; `deleteUser` in admin-app.js schreibt IDs in die Tombstone-Liste, `mergeCloudUsers` filtert sie aus der lokal-only-Liste
- **Schema-Validierung Cloud-Daten** (Issue 4): Neue Minimal-Validatoren `_validCloudUser`, `_validCloudType`, `_validCloudEvent` in `lifeguardclock.js` und `_validUser`, `_validType` in `admin-app.js` — ungültige Einträge (Nutzer: fehlendes `id`/`name`; Typen: fehlendes `key`/`logType`; Events: fehlendes ISO-Datum) werden mit `console.warn` verworfen, bevor Daten in localStorage gespeichert werden; betrifft `syncUsersFromCloud`, `syncCloudConfig` (Types + Events) und `loadUsers`/Types-Load in admin
- **Selektive catch-Blöcke** (Issue 9): Netzwerkfehler (`TypeError` / fetch-Meldung) bleiben still; unerwartete Parse-/Logik-Fehler werden mit `console.warn('[lgc] ...')` sichtbar gemacht
- **admin-server.py: Multi-Threading + Root-Redirect** (Issue 8): `HTTPServer` auf `ThreadingHTTPServer` umgestellt — parallele Browser-Anfragen (PROPFIND + GET) werden nicht mehr gestapelt; GET `/` leitet automatisch auf `/admin.html` weiter

### Tests

- **`test_LifeguardClock.html`**: Suite 41 `mergeCloudUsers mit removedIds` (5 Fälle); Suite 42 `_validCloudUser/_validCloudType/_validCloudEvent` (15 Fälle); Suite 43 `Rate-Limit Zähler/Lockout-Logik` (5 Fälle) — Sperrzeit auf 5 Minuten korrigiert
- **`test_admin.html`**: Suite 9 `safeColor CSS-Injection-Schutz` (5 Fälle); Suite 10 `_validUser/_validType Schema-Validierung` (11 Fälle)
- **`test_sw.html`**: CACHE_NAME auf `lgc-shell-v14` aktualisiert

### Geändert

- **Service Worker**: Cache-Version auf `lgc-shell-v14` erhöht — erzwingt Update auf allen installierten PWAs

### Behoben (Review 2)

- **Lockout-Sperrzeit konsistent auf 5 Minuten**: Kommentar, UI-Meldung (`submitAdminPw`) und Test-Suite 43 stimmten nicht mit `RATE_LOCKOUT_MS = 5 * 60 * 1000` überein — alle auf 5 Minuten vereinheitlicht
- **Admin Auto-Load leere Typen**: Auto-Load beim Start ignorierte leere `lgc_types.json` (Guard `length > 0`) — wird jetzt wie der manuelle Load-Button behandelt; leeres Array löscht korrekt die lokale Typ-Liste; ungültige Einträge werden per `_validType` gefiltert
- **CSS-Variablen-Tippfehler** (`LifeguardClock.html`): `var(--surface2)` → `var(--surface-2)`, `var(--muted)` → `var(--text-2)` — QR-Scanner-Overlay-Eingabefeld und Trennlinie wurden wegen unbekannter Variablen ohne korrekte Hintergrundfarbe gerendert
- **jsQR Lazy-Load Fehlerbehandlung**: Fehlt oder ist `jsqr.min.js` beschädigt, blieb der QR-Scanner-Overlay in halbem Zustand stehen — jetzt: `stopQrScanner()` + `showManualCloudForm()` auf Ladefehler

### Bekannte Restrisiken (bewusst akzeptiert)

- **Admin-Passwort-Fallback**: Bei erstmaligem Setup oder gelöschtem Storage fällt die App auf ein bekanntes Default-Passwort zurück. Mittelfristig soll ein First-Run-Setup-Zwang eingeführt werden.
- **Cloud-Credentials in `localStorage`**: WebDAV-Zugangsdaten liegen im Klartext im Browser-Storage. Empfehlung: dediziertes App-Passwort/Nebenkonto verwenden. Für Kiosk-Geräte mit physischer Zugangskontrolle akzeptabel.

---

## [0.8] – 2026-03-21

### Hinzugefügt

- **Content Security Policy (CSP)**: Alle 4 HTML-Dateien haben jetzt ein `<meta http-equiv="Content-Security-Policy">`-Tag mit `script-src 'self'` — Inline-Scripts und -Handler sind vollständig entfernt, XSS über Script-Injection wird vom Browser geblockt
- **JS-Extraktion**: Inline-`<script>`-Blöcke aus allen HTML-Dateien in externe JS-Dateien ausgelagert: `lifeguardclock.js`, `admin-app.js`, `dashboard-app.js`, `editor-app.js`
- **qrcode.min.js lokal gebündelt**: QR-Code-Generator in admin.html lädt jetzt aus lokalem Paket statt CDN
- **jsQR lokal gebündelt** (`jsqr.min.js`): QR-Scanner lädt jsQR jetzt aus dem lokalen Paket statt direkt vom CDN; funktioniert jetzt auch im Offline-/Kiosk-Betrieb ohne initiale Internetverbindung
- **Proxy-Layout (PC/localhost)**: Stempelkacheln werden im Browser bei `localhost` nebeneinander in fester Höhe (220 px) angezeigt statt hochskaliert auf Vollbild — übersichtlicher für die Web-Oberfläche

### Geändert

- **Alle Inline-onclick/onchange-Handler entfernt**: Statische Handler durch `addEventListener`, dynamische Handler durch Event-Delegation mit `data-*`-Attributen ersetzt — insgesamt ~44 Handler in LifeguardClock.html migriert
- **Service Worker** (`sw.js`): Cache-Version auf `lgc-shell-v12`, APP_SHELL enthält alle 5 neuen JS-Dateien
- **Fehlendes `#users-section`-Element**: `<div id="users-section">` im Tab Passwort ergänzt — `renderUsersSection()` hatte bisher ins Leere gerendert

### Behoben

- **PIN-Eingabe auf Touchscreens (Doppel-Auslösung)**: `touchend`-Handler auf dem Keypad prüft jetzt `e.cancelable` bevor `preventDefault()` aufgerufen wird; `click`-Handler ignoriert synthetische Clicks innerhalb von 500 ms nach `touchend` — verhindert doppelte Zifferneingabe bei nicht-cancelable Events (z. B. während Scroll-Geste auf Fire-Tablet / Silk)
- **XSS-Escaping editor.html Timeline**: Typ-Labels (`ti.label`) in Legende, Zeilen-Header und Segment-`title`-Attributen, sowie `logicalDay` im Timeline-Header jetzt über `escHtml()` escaped
- **dashboard.html `jumpToDay` onclick entfernt**: Kalender-Tage nutzen jetzt `data-iso`-Attribute + Event-Delegation
- **Inline-onclick `handleAction`**: `type.key` wird jetzt über `data-type`/`data-action`-Attribute übergeben
- **Schema-Validierung `lgc_users`**: Einträge ohne `id` oder `name` werden in `getUsers()` verworfen
- **Schema-Validierung Cloud-Typen**: Zentrale `normalizeType()`-Funktion validiert und normalisiert alle Typ-Felder; `color` wird gegen Whitelist geprüft, `key` gegen `[a-zA-Z0-9_-]`; ungültige Arrays/Zahlen werden verworfen
- **jsQR CDN-Fallback entfernt**: CDN-Nachlade-Versuch wurde durch CSP (`script-src 'self'`) sowieso blockiert — jetzt klarer Fehler statt stiller Fehlschlag
- **Editor: negative Dauer beim Bearbeiten verhindert**: Stop-vor-Start-Validierung greift jetzt auch beim nachträglichen Editieren (nicht nur beim Hinzufügen)
- **Editor: Import-Validierung**: `normalizeLogEntries()` filtert ungültige Einträge bei Cloud- und Datei-Imports (fehlende Pflichtfelder, ungültige Zeitstempel, unbekannte Aktionen)

### Tests

- **`test_LifeguardClock.html`**: Suite 35 `getUsers() Schema-Validierung` (6 Fälle); Suite 36 `filterValidCloudTypes()` (7 Fälle); Suite 37 `escHtml XSS-Escaping` (7 Fälle)
- **`test_sw.html`**: APP_SHELL + CACHE_NAME auf v12 aktualisiert; 3 neue Tests für neue JS-Dateien im Cache-Routing

---

## [0.7] – 2026-03-20

### Hinzugefügt

- **Per-User Cloud-Dateien (PIF)**: Jeder Nutzer bekommt eine eigene Cloud-Datei `lgc_pif_<userId>_YYYY-MM.json` — Stempel-Einträge werden sofort nach jedem Stempeln dorthin geschrieben; beim Login wird die Datei aus der Cloud geladen und mit dem lokalen Stand gemergt → aktiver Status ist jetzt geräteübergreifend konsistent (einstempeln auf Gerät A, ausstempeln auf Gerät B funktioniert korrekt)

### Geändert

- **QR-Scanner**: BarcodeDetector durch jsQR ersetzt — funktioniert jetzt auf allen Browsern (Firefox, Safari/iOS, ältere Android-WebViews); jsQR wird bei Bedarf von CDN nachgeladen (`jsdelivr.net`)
- **Dashboard Cloud- und Datei-Laden**: Erkennt und lädt jetzt beide Dateitypen — `lgc_pif_*` (per Nutzer) und `lgc_*_DATUM.json` (per Gerät); Einträge werden geräteübergreifend dedupliziert um Doppelzählung zu vermeiden wenn beide Quellen geladen werden
- **Kachel-Layout Landscape-Tablets**: `@media (max-height: 640px)` sorgt dafür dass genau 3 Stempelkacheln auf den Schirm passen (getestet auf Fire 7, 1024×600 px) — überschreibt die 768px-Desktop-Paddings die vorher 52px Bottom-Abstand erzwangen; Kachelhöhe via `height: calc((100vh - 148px) / 3)`, Schriften und Buttons kompakter
- **Editor Cloud-Laden**: Zeigt ausschließlich `lgc_pif_*`-Dateien im Dropdown — Gerätedateien können weiterhin per lokalem Datei-Picker geladen werden; PIF-Format wird korrekt geladen (`entries` → `log`) und gespeichert; Typen werden beim Cloud-Laden automatisch aus `lgc_types.json` aktualisiert (`lgc_cloud_types`-Fallback in `buildTypeMaps`)
- **About-Dialog**: Splash-Logo vergrößert (240 px), GitHub-Link ergänzt

### Behoben

- **Service Worker Cache-Version** auf `lgc-shell-v10` erhöht — erzwingt Cache-Update auf installierten PWAs so dass der neue jsQR-Scanner ausgeliefert wird statt des gecachten v0.6-Stands (mit BarcodeDetector)
- **Service Worker cached `/remote.php/` im Proxy-Modus**: Wenn die App über den lokalen Proxy (`localhost`) läuft, wurden same-origin `/remote.php/…`-Requests fälschlicherweise in den Cache geschrieben — jetzt immer Network-Only
- **XSS-Escaping editor.html**: `e.nutzer` im Edit-Input-`value`-Attribut und in der Anzeigespalte, `ti.label` im Typ-Badge, `t.logType`/`t.label` im Typ-Dropdown und Cloud-Picker-`href` / Dateiname jetzt konsequent über `escHtml()` escaped; `populateTypSelect()` escaped jetzt `t.logType` und `t.label`
- **XSS-Escaping dashboard.html**: Typ-Labels (`T_INFO[t]?.label`) in Übersichts-, Tages-, Wochen- und Personen-Tabellen sowie Personennamen in Tages- und Wochen-Tabellenzeilen jetzt escaped
- **XSS-Escaping LifeguardClock.html**: `tl` (Typ-Label) im Badge der Edit-Modal-Tabelle escaped; `stopUserSessions`- und `openEditModal`-Buttons nutzen jetzt `data-uid`/`data-name`-Attribute statt unsicherer String-Interpolation im `onclick`-Handler (verhindert JS-Injection durch Sonderzeichen in Benutzernamen)
- **Orientierungs-Inkonsistenz**: `screen.orientation.lock()` rief bisher `'landscape'` auf — widerspricht Manifest (`"orientation": "portrait"`) und CSS-Fallback (zeigt „Bitte Gerät drehen" im Querformat); jetzt `'portrait'`
- **Event-Listener-Leak dashboard.html**: `renderPersonFilter()` hat bei jedem `renderAll()`-Aufruf einen neuen Click-Handler am `#person-filter`-Element registriert — Listener wird jetzt einmalig beim Initialisieren gesetzt
- **Versionsdrift**: `APP_VERSION` in `LifeguardClock.html` auf `'0.7'` aktualisiert

### Tests

- **`test_LifeguardClock.html`**: Suite 34 für `mergeUserEntries` — 6 Testfälle (leere Eingabe, null, neue Einträge, Duplikate, Mischung, Sortierung)
- **`test_sw.html`**: Neuer Testfall „same-origin `/remote.php/` (Proxy-Modus localhost) → network-only"

---

## [0.6] – 2026-03-19

### Hinzugefügt

- **Zentrale Typen-Verwaltung** (`lgc_types.json`): Stempel-Typen werden jetzt zentral in der Cloud gespeichert und in `admin.html` verwaltet (Anlegen, Bearbeiten, Löschen) — gelten automatisch für alle Geräte beim nächsten Start
- **Typen-Karte in admin.html**: Neue Karte „Stempel-Typen" — vollständige Formular-Bearbeitung aller Typ-Felder (key, label, logType, Farbe, Berechtigung, Max-Dauer, Pflichtpause, Zeitfenster, Mutex, AutoStart); farbige Punkte zeigen Typ-Farbe direkt in der Liste
- **Permissions automatisch aktuell**: Berechtigungs-Checkboxen beim Nutzer-Anlegen/Bearbeiten kommen jetzt aus den zentralen Typen — neue Typen erscheinen ohne Anpassung der Konfiguration sofort
- **Per-device Overrides**: Gerätekonfiguration enthält jetzt nur noch `typeOverrides` (disabled + zeitfenster pro Typ) statt vollständiger Typen-Kopie
- **Auto-Registrierung**: Findet `silentConfigCheck` keine `lgc_config_<deviceId>.json` in der Cloud (HTTP 404), wird die Gerätekonfiguration automatisch gepusht — Gerät erscheint danach in der admin.html-Gerätesuche
- **10 Farben**: Farbpalette erweitert von 5 auf 10 — neu: `orange`, `lime`, `cyan`, `violet`, `pink`, `grey`; konsistent in LifeguardClock.html, admin.html, dashboard.html und editor.html
- **Geräteinfo im Admin-PIN-Popup**: Zeigt Geräte-ID und Cloud-Sync-Status (Uhrzeit letzter Sync oder Fehlertext) direkt beim Admin-Login-Prompt
- **„Gerät drehen"-Overlay nur auf Touchgeräten**: Media-Query `pointer: coarse` begrenzt das Hochformat-Overlay auf echte Mobilgeräte — erscheint nicht mehr auf Laptops oder Desktops
- **PWA Statusleiste**: `viewport-fit=cover` + `background:#09090d` auf `<html>` — verhindert weißen Streifen im Statusleistenbereich auf Android/iOS

### Geändert

- **`lgc_config_<deviceId>.json`**: Neues Format `v2` — enthält nur noch gerätespezifische Felder + `typeOverrides`, keine vollständige Typ-Definition mehr (Rückwärtskompatibilität zu v1-Format gewährleistet)
- **`config.js`**: `types`-Array dient nur noch als lokaler Fallback; globale Typen werden aus `lgc_types.json` geladen
- **`silentConfigCheck`**: Prüft jetzt zusätzlich `lgc_types.json` — bei Änderung automatischer Reload; fehlende Gerätekonfiguration löst Auto-Push aus
- **Orientierungssperre**: JS `screen.orientation.lock()` entfernt — PWA-Manifest übernimmt Portrait-Erzwingung ohne Animations-Flackern beim Start
- **Service Worker**: Cross-Origin-Requests (Cloud/WebDAV beliebiger Anbieter) werden nicht mehr gecacht — vorher war nur Nextclouds `/remote.php/` explizit ausgenommen; basename-Matching für App-Shell ist jetzt kompatibel mit GitHub Pages Subdirectory-Deployment; Cache auf `lgc-shell-v9`
- **`genId()` in `admin.html`**: Nutzer-IDs werden jetzt via `crypto.randomUUID()` erzeugt (Fallback: `Date.now() + random`), statt nur `Date.now()` — keine Kollisionen bei schnellen Mehrfachaktionen

### Behoben

- **Monatswechsel-Bug**: Auto-Stop an der Tagesgrenze (z. B. 04:00 Uhr) hat am Monatsende falsche Dauern (0 ms) erzeugt, weil `calcDurationMs` und `getTypeStartMs` nur den aktuellen Monats-Log durchsuchten — jetzt wird auch der Vormonats-Log einbezogen (`getPrevLog`)
- **User-Rename**: Umbenennen eines Nutzers hat alle bisherigen Log- und Backup-Einträge unter dem alten Namen belassen — Auswertungen zeigten dieselbe Person doppelt; alle `lgc_log_*`- und `lgc_backup_*`-Einträge werden jetzt beim Umbenennen mitgezogen
- **Cloud-Sync überschreibt lokale PINs**: Startup-Sync hat lokal gesetzte PINs (Hash+Salt) mit dem Cloud-Stand überschrieben, wenn dort noch eine OTP-Version stand — neues Merge-Verhalten bevorzugt die lokale Version sofern der Nutzer seine PIN bereits gesetzt hat
- **Cloud-PIN-Reset nicht wirksam**: Admin-Reset in `admin.html` (PIN löschen + `mustChangePIN: true`) wurde auf Geräten ignoriert, die bereits einen lokalen Hash hatten — expliziter Admin-Reset (kein `salt` in Cloud) gewinnt jetzt immer
- **CSV Formula Injection**: Felder wie Nutzername und Typ-Bezeichnung in CSV-Exporten wurden ohne Schutz gegen Formel-Injection ausgegeben; `=`, `+`, `-`, `@`, Tab, CR als Zell-Präfix werden jetzt neutralisiert — betrifft Haupt-App und Dashboard
- **Basic Auth bricht bei Nicht-ASCII-Credentials**: `btoa()` direkt auf Klartext aufgerufen; Umlaute oder andere Nicht-ASCII-Zeichen in Nextcloud-Passwörtern konnten die Verbindung brechen — jetzt `btoa(unescape(encodeURIComponent(...)))` in `LifeguardClock.html` (8 Stellen) und `admin.html`

### Sicherheit

- **`einmalpins.html` aus Release-ZIP entfernt**: Datei enthält echte Mitgliedernamen und aktive Einmal-PINs und darf nie verteilt werden (war bereits in `.gitignore`, fehlte aber im Release-Script)
- **`fully-settings.json` aus Release-ZIP entfernt**: Enthält verschlüsselte Kiosk- und Remote-Admin-Passwörter sowie den Betreibernamen — gerätespezifisch, nicht für Weitergabe geeignet (war bereits in `.gitignore`)

### Tests

- **`test_sw.html`**: Routing-Logik auf neuen SW-Stand aktualisiert (Cross-Origin → `network-only`, basename-Matching, `lgc-shell-v9`)
- **`test_admin.html`**: `authHeader` verwendet jetzt Unicode-sicheres Encoding; neuer Testfall für Umlaute in Credentials
- **`test_LifeguardClock.html`**: Suite 21 (Push-Export) korrigiert — `types` dürfen nicht mehr im Geräte-Export stehen; Kettenreaktion-Regressionstest als in v0.6 strukturell behoben dokumentiert

---

## [0.5] – 2026-03-18

### Hinzugefügt

- **Maskable PWA-Icon**: `Logo-icon.png` (schwarzer Hintergrund, kein Text) als `maskable`-Icon im Manifest — Android zeigt adaptives Icon ohne weißen Rand
- **Manuelle Cloud-Eingabe**: Formular (URL, Benutzername, App-Passwort) immer sichtbar unterhalb des QR-Scanners — kein separater Fallback-Modus mehr, funktioniert auf allen Geräten
- **iOS-Kompatibilität**: Kein BarcodeDetector → Video wird ausgeblendet, Formular bleibt — Cloud-Einrichtung auf Safari/iOS vollständig möglich
- **Geräte-Registrierung**: Nach QR-Scan oder manueller Cloud-Eingabe wird `lgc_config_<deviceId>.json` sofort in die Cloud geschrieben — Gerät erscheint dadurch direkt in der Gerätesuche von `admin.html`
- **PWA-Update-Toast**: Service Worker `controllerchange`-Event → App zeigt Toast „Update installiert" und lädt automatisch neu
- **Cloud Deploy-Signal**: Admin kann in `admin.html` (Tab Cloud & Gerät) ein Deploy-Signal senden (`lgc_deploy.json`) — alle verbundenen Geräte laden beim nächsten `silentConfigCheck` automatisch neu
- **XSS-Härtung admin.html**: Geräte-IDs und Zeitfenster-Werte in `innerHTML` konsequent mit `escHtml()` escaped

---

## [0.4] – 2026-03-17

### Hinzugefügt

- **Fallback-Konfiguration**: Fehlt `config.js` (z. B. GitHub Pages), startet die App automatisch mit Minimal-Config (nur Anwesenheit, Admin-PIN `000000`) — ermöglicht Hosting ohne sensible Dateien im Repo
- **GitHub Pages Hosting**: App direkt über GitHub Pages hostbar — kein eigener Server nötig; Fallback greift automatisch wenn `config.js` fehlt
- **QR-Code Cloud-Setup**: Admin erzeugt Einrichtungs-QR in `admin.html` → Mitglieder scannen auf dem Login-Screen → Cloud automatisch konfiguriert (BarcodeDetector API)
- **Admin-Tabs**: Admin-Bereich in Tabs unterteilt (Protokoll, Stunden, Passwort, Zeitfenster, Cloud & Gerät)
- **Stille Konfig-Aktualisierung**: Gerätekonfiguration wird beim App-Start und bei Netzwerkrückkehr automatisch aus der Cloud aktualisiert (ohne Benutzerinteraktion)
- **Hosting-Dokumentation**: README um Abschnitt „Hosting / Installation" erweitert (GitHub Pages/PWA, Tablet/Kiosk, Windows); DOKUMENTATION.md erklärt Fallback-Config mit Sicherheitshinweis

### Geändert

- **Default Admin-Passwort**: `Admin1234` → `Admin19101913`
- **Nutzerverwaltung**: Aus dem Stempeluhr-Admin entfernt — erfolgt jetzt ausschließlich über `admin.html`
- **Cloud & Gerät**: „In Cloud sichern" und „Als Datei herunterladen" für Nutzerdaten entfernt (Verwaltung über `admin.html`)

### Sicherheit

- **XSS-Härtung**: Alle innerHTML-Stellen mit dynamischen Nutzerdaten (Namen, PINs, Labels) konsequent mit `escHtml()` escaped — betrifft LifeguardClock.html, dashboard.html und editor.html
- **Admin-Passwort gehasht**: Admin-Passwort wird per SHA-256 + Salt in localStorage gespeichert statt im Klartext; Migration von Altbestand automatisch

### Tests

- **test_admin.html**: Neue Testsuite für admin.html-Kernlogik (OTP-Erzeugung, ID-Generierung, HTML-Escaping, Nutzerverwaltung, Auth-Header)
- **test_sw.html**: Neue Testsuite für Service Worker (Request-Routing, APP_SHELL-Konfiguration, Edge Cases)

---

## [0.2] – 2026-03-17

### Hinzugefügt

- **Service Worker** (`sw.js`): App-Shell offline-fähig (Cache-First für HTML/Logo/Manifest, Network-First für config.js und WebDAV)
- **`cloudSyncDebounceSeconds`** in `config.js`: Cloud-Sync-Verzögerung konfigurierbar; im Proxy-Betrieb (`localhost`) wird sie ignoriert — sofortiger Sync
- **`lgc_type_config`** (localStorage): LifeguardClock schreibt Typ-Konfiguration (logType, label, color) beim Start; Dashboard und Editor lesen daraus Farben und Labels — unabhängig davon ob `config.js` im Browser verfügbar ist
- **Editor Cloud-Integration**: Buttons „☁ Cloud" (Datei aus WebDAV laden) und „☁ Speichern" (zurückschreiben) im Proxy-Betrieb
- **Zeitfenster über Mitternacht**: Fenster wie `22:00–02:00` werden korrekt erkannt (`start > end` → `now >= start || now < end`)
- **`make-release.ps1`**: Reproduzierbares Release-ZIP ohne sensible Dateien (`config.js`, `admin_config.js`)
- **Kaskadierter Stopp**: Wird ein Typ gestoppt, werden automatisch alle Typen beendet die ihn in `autoStartKeys` referenzieren (z. B. Anwesenheit beenden stoppt laufenden Wach-/Sanitätsdienst)

### Geändert

- **Umbenennung**: `stempeluhr.html` → `LifeguardClock.html`, Präfix `stempeluhr_` → `lgc_` (localStorage-Keys und Cloud-Dateien)
- **Log-Key nach Monat**: `lgc_log_YYYY` → `lgc_log_YYYY-MM` — begrenzt Wachstum auf ~120 KB/Monat statt unbegrenzt pro Jahr
- **Einheitliche Cloud-Zugangsdaten**: Ein einziger `lgc_cloud`-Key für LifeguardClock, Dashboard, Editor und admin.html — Eingabe in einer App gilt sofort in allen anderen
- **Typ-Farben** in Dashboard, Editor und „Meine Stunden": Alle Apps verwenden jetzt die in `config.js` konfigurierten Farben (`blue`, `amber`, `red`, `green`, `violet`) statt hardcodierter Positionen
- **Admin-Server**: Bindet jetzt ausschließlich auf `127.0.0.1` (vorher `0.0.0.0` — im LAN erreichbar)

### Behoben

- **`calcDurationMs`**: Trifft der Rückwärtsscan zuerst auf einen `stop`-Eintrag, wird `0` zurückgegeben statt den falschen Start zu nehmen — verhindert fehlerhafte Dauern bei Dateninkonsistenz (z. B. `start, stop, stop`)
- **Zeitfenster-Vergleich**: Numerisch statt lexikografisch — `9:00` wurde früher größer als `10:00` bewertet
- **CORS**: Korrekte Header-Behandlung für WebDAV-Requests vom Browser
- **`crypto.randomUUID()`**: Fallback für ältere Android WebViews (Fire OS)
- **Admin-Log-Tabelle**: Scrollbereich hatte kollabierte Höhe — Tabelle zeigte nur eine Zeile
- **„Meine Stunden"-Farben**: `color: 'amber'` wurde als ungültiger CSS-Wert direkt gesetzt; jetzt `var(--amber)`
- **5 weitere Bugs** aus Code-Review (Kettenreaktion leere Cloud-Types, defaultUsers-Schutz, Tageswechsel-Auto-Stop u. a.)

---

## [0.1-rc1] – 2026-03-15

Erste veröffentlichte Version.

### Enthalten

- PIN-Login (6 Stellen, SHA-256 + Salt)
- Konfigurierbare Stempel-Typen (`CONFIG.types[]`) mit Farben, Zeitlimits, Pflichtpausen, Zeitfenstern, Berechtigungen
- Automatiken: `mutexKeys`, `autoStartKeys`, `maxDurationMs`/`cooldownMs`, `requiresZeitfenster`
- Admin-Bereich: Log, Stunden-Übersicht, Nutzer-/PIN-Verwaltung, Zeitfenster-Editor, Cloud-Sync
- Cloud-Sync zu Nextcloud / WebDAV (gerätebasierte Dateinamen für Multi-Gerät-Betrieb)
- Kaskadierter Tageswechsel-Auto-Stop (`dayBoundaryHour`)
- Auswertungs-Dashboard (`dashboard.html`): Tabs Übersicht / Tage / Wochen / Personen / Export, Korrelationsanalyse, Aktivitätskalender
- Log-Editor (`editor.html`): Inline-Bearbeitung, Paar-Validierung, Timeline, Undo/Redo (50 Schritte)
- Benutzerverwaltung (`admin.html`): Cloud-basiert, Einmal-PINs
- Kiosk-Modus: Vollbild, Wake Lock, Tastatur-/Gesten-Sperre
- Lokaler Proxy-Server (`admin-server.py`) für CORS-freien WebDAV-Zugriff
- PWA-Manifest (`manifest.json`), Portrait-Erzwingung
- Unit-Tests für Kernlogik, Dashboard-Aggregation und Editor-Validierung
