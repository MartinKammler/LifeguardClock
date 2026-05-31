# Release Notes – LifeguardClock v1.4.2

## Dashboard: aussagekräftige Tätigkeits-Anteile statt Korrelation

---

Die Übersicht im Dashboard zeigte bisher eine personenübergreifende
Pearson-Korrelation („Anwesenheit ↔ Typ"). Auf dem aggregierten Gesamt-Dashboard war
das wenig aussagekräftig. Ersetzt durch zwei verständliche, club-weite Kennzahlen.
Keine Konfigurationsänderung nötig.

## Was neu ist

### 1) Tätigkeits-Anteile (ohne Anwesenheit)

Wieviel Prozent der **geleisteten Arbeit** entfällt auf jede Tätigkeit. Anwesenheit ist
die Klammer und zählt nicht als eigene Scheibe — die echten Tätigkeiten (Wachdienst,
Sanitätsdienst, Helfer, Ausbildung, Verwaltung) summieren sich zu **100%**.

Beispiel: „Wachdienst 60% · Sanitätsdienst 25% · Helfer 15%".

### 2) Anteil an der Anwesenheit

Für jede **anwesenheitspflichtige** Tätigkeit (Wachdienst, Sanitätsdienst, Helfer): wie
viel Prozent der Anwesenheit damit gefüllt wurde — `Tätigkeits-Stunden / Anwesenheit ×
100`. Zeigt, wie produktiv die Präsenzzeit genutzt wurde.

Hinweise:
- Die Balkenbreite ist auf 100% gedeckelt, die **Zahl kann über 100%** liegen, wenn mehrere
  Dienste parallel zur selben Anwesenheit laufen.
- „Anwesenheitspflichtig" wird aus der Typ-Konfiguration abgeleitet (`autoStartKeys`
  enthält `anwesenheit`); ohne Cloud-Typkonfig greift ein Fallback für
  Wachdienst/Sanitätsdienst/Helfer.

Beide Kennzahlen sind **club-weit** (über alle Personen und den geladenen Zeitraum) und
brauchen — anders als die alte Korrelation — keine Mindest-Personenzahl. Die
„% der Anwesenheit"-Karten in der **Personen-Detailansicht** bleiben unverändert.

## Service Worker

`CACHE_NAME` wird automatisch aus `APP_VERSION` abgeleitet: `lgc-shell-v1.4.2`. Beim
nächsten Laden aktualisiert sich die PWA.

## Update / Migration

- Keine Konfigurationsänderung nötig.
- Betrifft nur das **Dashboard** (Auswertung); Stempeluhr/Editor unverändert.

## Bekannte Einschränkungen

- Die Quoten in „Anteil an der Anwesenheit" können > 100% sein (parallele Dienste) — das
  ist fachlich korrekt, aber erklärungsbedürftig.
- Echte zeitliche Überdeckung (Intervall-Vereinigung) wird nicht berechnet; die Kennzahlen
  beruhen auf aggregierten Stundensummen.
