# Release Notes – LifeguardClock v1.3.18

## Auto-Stop-Reasons, Editor-Review, Event-Zeitfenster für alle Typen

---

## Was neu ist

### 1) Auto-Stops haben jetzt einen Grund

Bisher schrieb die Stempeluhr `auto: true` ohne weitere Information.
Jetzt steht optional ein **`autoReason`** dabei. Sechs Quellen sind
benannt:

| Reason | Klartext |
|---|---|
| `maxDuration` | Max-Dauer erreicht (2 h Wach, 6 h Sani) |
| `zeitfensterEnd` | Zeitfenster abgelaufen |
| `dayBoundary` | Tageswechsel (04:00) |
| `shutdown` | Gerät heruntergefahren |
| `adminUserStop` | Per Admin ausgestempelt |
| `adminStopAll` | Admin: Alle ausstempeln |

Bestehende PIFs ohne `autoReason` bleiben gültig — Konsumenten lesen
defensiv und zeigen „Automatisch erzeugter Stop" als Fallback.

### 2) Editor-Validator: „Auto-Stop prüfen"

Beim **„Alles prüfen"** erscheinen zusätzlich zu open-start/orphan-stop/
double-start/short-pair auch „Auto-Stop prüfen"-Karten — aber nur für
die vier Reasons, die echte Aufmerksamkeit verlangen: `maxDuration`,
`zeitfensterEnd`, `dayBoundary`, `shutdown`. Admin-Stops
(`adminUserStop`, `adminStopAll`) sind bewusste Aktionen → kein Review.

Pro Karte zwei Aktionen:

- **✓ Korrekt**: setzt `confirmed: true` + `confirmedAt`. Auto-Flag und
  Reason bleiben als Historie. Beim nächsten Validate ausgefiltert.
- **🕐 Anpassen & bestätigen**: ändert `zeitstempel`, berechnet
  `dauer_ms` aus dem zugehörigen Start neu, setzt `confirmed: true` +
  `editedAt`. Für die häufigen Fälle „vergessen auszustempeln" und
  „Auto-Stop war zu spät/zu früh".

### 3) Auto-Badge unterscheidet confirmed

In der normalen Editor-Tabelle (nicht nur im Validator) ist das
Auto-Badge jetzt **orange** für „noch zu prüfen" und **grau mit ✓**
für „bestätigt". Tooltip zeigt den Reason im Klartext und bei
confirmed zusätzlich „geprüft & bestätigt".

### 4) Event-Zeitfenster für alle Typen

Im Admin (`admin.html`) kannst du beim Anlegen eines Events jetzt
Zeitfenster für **alle** Typen setzen — nicht nur für die mit
`requiresZeitfenster`. Beispiel-Anwendungsfall: an einem Eventtag soll
die Anwesenheit nur 08:00–22:00 möglich sein.

Die Stempeluhr respektiert das via neuer Helper-Funktion
`typeNeedsZfCheck`: ein Typ ohne `requiresZeitfenster` wird **temporär**
unter Zeitfenster-Pflicht gestellt, solange ein Event-Override für ihn
aktiv ist. Außerhalb des Events verhält sich der Typ wieder
unbeschränkt — kein Verhalten ändert sich außerhalb von Eventtagen.

### 5) Bugfix: Hardcoded Tagesgrenze im Editor

`buildValidationIssues` nutzte `const DAY_BOUNDARY = 4;` hardcoded. Bei
abweichendem `dayBoundaryHour` in der Config waren Validator-Ergebnisse
inkonsistent zu Stempeluhr, Dashboard und Admin. Jetzt aus
`CONFIG?.dayBoundaryHour ?? 4`.

---

## Geänderte Dateien

| Datei | Was |
|---|---|
| `lifeguardclock.js` | `AUTO_REASONS` + `autoReasonLabel`; 6 Auto-Stop-Stellen mit `autoReason`; `typeNeedsZfCheck` + 3 Call-Sites (handleAction, checkZeitfensterEnd, syncDashboard); Log-Viewer-Tooltip |
| `editor-app.js` | `AUTO_STOP_REVIEW_REASONS` + `AUTO_REASON_LABELS` + `autoReasonLabel`; neuer Issue-Typ `auto-stop-review`; `applyAutoStopConfirmFix` + `applyAutoStopAdjustFix`; Karten-Render + 2 Click-Handler; Auto-Badge orange/grau; `DAY_BOUNDARY` aus Config |
| `editor.html` | CSS `badge-issue-type.auto-stop-review` + `badge-auto.confirmed` |
| `admin-app.js` | `getZfTypes()` gibt alle Typen zurück |
| `tests/test_LifeguardClock.html` | Neue Suite `typeNeedsZfCheck` (5 Tests); `autoReason`-Roundtrip-Test + Rückwärtskompatibilitäts-Test |

---

## Service Worker

- `CACHE_NAME`: `lgc-shell-v1.3.18` (automatisch aus `APP_VERSION` abgeleitet)

## Migration / Update-Hinweise

Keine. Alle neuen Felder (`autoReason`, `confirmed`, `confirmedAt`,
`editedAt`) sind optional. Bestehende PIFs/Logs werden unverändert
weiterverwendet; Konsumenten lesen defensiv.
