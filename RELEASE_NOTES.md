# Release Notes – LifeguardClock v1.2.2

## Transparentere Datenbereinigung & besseres Feedback

---

## Überblick

Dieses Release schärft vier UX- und Datenintegritätspunkte, die im Code-Review von v1.2.1
identifiziert wurden: die Monatsbereinigung zeigt jetzt eine vollständige Vorschau der zu
löschenden Kurzstempel-Paare, das Dashboard meldet ignorierte Stop-Einträge, ein irreführender
frühzeitiger Toast bei Mehrpersonen-Eingabe wurde entfernt, und Ladefehler der Typ-Konfiguration
sind jetzt sichtbar.

---

## Änderungen im Detail

### Monatsbereinigung: Vorschau vor dem Löschen

Die Monatsbereinigung entfernt Stempel-Paare unter 15 Minuten. Bisher erschien nur eine
Zahlmeldung — der User wusste nicht, welche Einträge betroffen waren.

Jetzt wird vor dem Schreiben ein Bestätigungsdialog angezeigt mit der vollständigen Liste
der betroffenen Paare:

```
3 Kurzstempel-Paare (unter 15 Minuten) werden unwiderruflich gelöscht:

• Max Muster  ·  wachdienst  ·  21.05.2026 08:00–08:07 (7 min)
• Anna Müller  ·  anwesenheit  ·  20.05.2026 14:30–14:38 (8 min)
• Yannick Rehberg  ·  wachdienst  ·  19.05.2026 10:00–10:05 (5 min)

Fortfahren?
```

„Abbrechen" bricht die gesamte Bereinigung ab — es wird nichts in die Cloud geschrieben.

Der Modal-Text nennt jetzt außerdem alle drei Aktionen explizit:
- Verschiebt Einträge in den richtigen Monat
- Entfernt Kurzstempel-Paare unter 15 Minuten
- Ergänzt ggf. fehlende Anwesenheits-Blöcke

### Dashboard meldet ignorierte Stop-Einträge

Wenn das Dashboard einen Stop-Eintrag findet, dem kein Start auf demselben logischen Tag
zugeordnet werden kann, wird dieser Eintrag ignoriert. Bisher geschah das stillschweigend.

Jetzt erscheint nach dem Laden ein Toast:
„X Stop-Einträge ohne Start ignoriert – bitte im Editor prüfen."

### Kein irreführender Toast bei Mehrpersonen-Eingabe

Beim Hinzufügen von Einträgen für mehrere Personen gleichzeitig erschien sofort
„N Personen hinzugefügt" — bevor die Cloud-Speicherungen abgeschlossen waren.
Dieser Toast ist entfernt. Die individuellen Einzel-Toasts pro Person (Success/Error)
bleiben erhalten und sind aussagekräftiger.

### Dashboard: Fehler beim Laden der Typ-Konfiguration sichtbar

Schlägt das Laden von `lgc_types.json` aus der Cloud mit einem Netzwerk- oder Parse-Fehler
fehl, erscheint jetzt ein Hinweis-Toast statt eines stillen Fallbacks auf veraltete
localStorage-Typen.

---

## Service Worker

- `CACHE_NAME` auf `lgc-shell-v27` erhöht.

## Version

- `APP_VERSION = '1.2.2'`
