# Release Notes – LifeguardClock v1.4.4

## Neue Dashboard-Timeline + saubere Auto-Markierung beim Editieren

---

Dieses Release bringt eine neue Auswertungsansicht im Dashboard und behebt eine
Unstimmigkeit beim Bearbeiten automatischer Einträge im Editor. Keine
Konfigurationsänderung nötig.

## Was neu ist

### 1) Dashboard: Timeline-Tab (Tages-Gantt für alle Personen)

Neuer Tab **„Timeline"** im Dashboard. Er zeigt für **einen Tag** alle Personen
gleichzeitig als **Gantt-Balken auf einer Tageszeit-Achse** – also nicht nur „wie viele
Stunden", sondern **wann** wer welche Tätigkeit gemacht hat.

- **Eine Zeile pro Person**, sortiert nach der ersten Aktivität des Tages.
- **Anwesenheit** als blasser Hintergrund-Balken über die Präsenzzeit; die echten
  **Tätigkeiten** (Wachdienst, Sanitätsdienst, Helfer, Ausbildung, Verwaltung) liegen als
  kräftige farbige Segmente darauf.
- **Stunden-Achse** dynamisch von der ersten bis zur letzten Aktivität des Tages, auf
  volle Stunde gerundet.
- **Vor/Zurück-Navigation** wie in der Tage-Ansicht.
- **Tooltip** je Balken: Person · Tätigkeit · Uhrzeit von–bis · Dauer.

Intern liefert `buildDB` jetzt zusätzlich `DB.intervals`; die reinen Funktionen
`timelineAxis` und `sortPersonsByFirstActivity` sind mit Tests abgedeckt.

### 2) Editor: handeditierter Auto-Eintrag wird als bearbeitet markiert

Automatische Ausstempelungen tragen ein `auto`-Tag. Bisher blieb dieses Tag beim
Bearbeiten in der Tabelle unverändert – ein von Hand korrigierter Auto-Stop behielt das
schlichte **„Auto"-Badge** und tauchte weiter als **„Auto-Stop prüfen"** in der
Validierung auf.

Ab v1.4.4 setzt das Editieren eines `auto`-Eintrags `confirmed:true` + `editedAt`
(`auto`/`autoReason` bleiben als Historie erhalten) – konsistent zum Validierungs-Panel.
Das Badge wird **„Auto ✓"**, und der Eintrag fällt aus der Auto-Stop-Prüfschleife.

## Service Worker

`CACHE_NAME` wird automatisch aus `APP_VERSION` abgeleitet: `lgc-shell-v1.4.4`. Beim
nächsten Laden aktualisiert sich die PWA (ggf. zweimal neu laden, bis der neue Service
Worker greift).

## Update / Migration

- Keine Konfigurationsänderung nötig.
- Betrifft **Dashboard** (neue Ansicht) und **Editor** (Auto-Markierung); Stempeluhr
  unverändert.

## Bekannte Einschränkungen

- Die Timeline zeigt nur Tage mit abgeschlossener Arbeit; ein Tag mit ausschließlich noch
  offener Stempelung erscheint nicht in der Tagesnavigation.
- Die Pausen-Endzeit der Zwangspause (v1.4.3) wird weiterhin ohne Live-Countdown
  angezeigt.
- Der Editor-Pfad `saveEdit` ist DOM-gebunden und durch die Headless-Tests nicht direkt
  abgedeckt (verifiziert per Code-Review + Regressionslauf).
