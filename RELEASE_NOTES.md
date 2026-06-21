# Release Notes – LifeguardClock v1.4.3

## Zwei praxisnahe Korrekturen: Editor-Nachträge trotz laufender Dienste & sichtbare Zwangspause

---

Dieses Patch-Release behebt zwei Punkte aus dem Tagesbetrieb. Keine Konfigurationsänderung
nötig.

## Was neu ist

### 1) Editor: Vortage korrigieren, während heute jemand im Dienst ist

Bisher wurde eine **heute noch laufende** Stempelung (jemand ist eingestempelt und macht
gerade z. B. Wachdienst) als „fehlende Stempelposition" gewertet. Faktisch korrekt – aber
sie blockierte das Korrigieren oder Nachtragen von Positionen der **Vortage**.

Ab v1.4.3 gelten am **aktuellen logischen Tag** noch offene Stempelungen als legitim
(Tagesgrenze `CONFIG.dayBoundaryHour`, Default 4 Uhr – Nachtwachen über Mitternacht sind
mit abgedeckt):

- Sie erscheinen **nicht** mehr als `open-start`-Issue im „Alle prüfen"-Panel.
- Sie **blockieren nicht** mehr das Speichern.

Offene Positionen von **Vortagen** (vergessenes Ausstempeln) bleiben weiterhin als Fehler
sichtbar und blockierend – das sind ja die echten Fälle.

### 2) Stempeluhr: Zwangspause klar sichtbar statt „verschwundenem" Button

Nach Ablauf des 2-Stunden-Limits (Typen mit `cooldownMs`, z. B. Wachdienst) wirkte die
30-minütige Pflichtpause wie ein Bug: Die Kachel klappte ein, rutschte in die Scroll-Liste,
und der erklärende Hinweis war ausgeblendet – viele dachten an einen Fehler.

Ab v1.4.3 bleibt die Kachel während der Pause **sichtbar gepinnt und ausgeklappt** und zeigt
deutlich:

> ⏸ **Zwangspause bis HH:MM Uhr**

Kein Countdown – nur die Endzeit. Nach Ablauf wird der Button automatisch wieder freigegeben.

> **Tipp:** Die Pausendauer (z. B. 30 → 15 Minuten) lässt sich rein über das Admin-UI
> einstellen: *Typen → Wachdienst → Feld „Cooldown" (Minuten) → Typen speichern*. Die Pause
> entsteht nur beim automatischen 2h-Stopp – „Neue Schicht"/Verlängern oder manuelles
> Beenden lösen keine Pause aus.

## Service Worker

`CACHE_NAME` wird automatisch aus `APP_VERSION` abgeleitet: `lgc-shell-v1.4.3`. Beim
nächsten Laden aktualisiert sich die PWA.

## Update / Migration

- Keine Konfigurationsänderung nötig.
- Betrifft **Editor** (Validierung/Speichern) und **Stempeluhr** (Pausen-Anzeige);
  Dashboard unverändert.

## Bekannte Einschränkungen

- Die Erkennung „heutiger logischer Tag" nutzt die bestehende `logicalDay`-Hilfsfunktion,
  die lokale Zeit und UTC mischt; nahe Mitternacht UTC ist ein theoretischer Off-by-one
  möglich. Für Tagesstempel im Badbetrieb praktisch irrelevant; als separater Punkt notiert.
- Die Pausen-Endzeit wird ohne Countdown angezeigt; die verbleibende Dauer ist nicht live
  sichtbar.
