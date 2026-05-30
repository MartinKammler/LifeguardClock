# Release Notes – LifeguardClock v1.4.1

## Lesbare, namensbasierte Benutzer-IDs + Klarnamen im Editor

---

Patch-Release. Behebt eine Inkonsistenz bei der Vergabe von Benutzer-IDs
und macht die Editor-Cloud-Auswahl wieder lesbar. Keine
Konfigurationsänderung nötig.

## Was neu ist

### 1) Neu angelegte Nutzer bekommen lesbare IDs

**Vorher:** Über die Admin-Oberfläche oder die In-App-Nutzerverwaltung
angelegte Nutzer erhielten eine zufällige ID wie
`u33b7561e-c374-417d-a7f3-1bdb9366aa82`. Die vordefinierten Nutzer hatten
dagegen lesbare IDs (`manuel_lied`, `carmen_fest`). Das war inkonsistent
und im Editor kaum zuzuordnen.

**Jetzt:** Beide Anlage-Pfade erzeugen einen stabilen, lesbaren Slug aus
dem Namen:

```
Leon Lied        → leon_lied
Bärbel Petermann → baerbel_petermann
```

- Umlaute/ß werden umgeschrieben (`ä→ae`, `ö→oe`, `ü→ue`, `ß→ss`), übrige
  Diakritika entfernt, Sonderzeichen zu `_` zusammengefasst.
- Kollisionen werden mit `_2`, `_3`, … aufgelöst — geprüft gegen
  bestehende IDs **und** gelöschte (Tombstones), damit keine alte ID
  wiederverwendet wird.
- Lässt sich aus einem Namen kein gültiger Slug bilden, bleibt es bei der
  bisherigen `u…`-Variante (Fallback).

**Stabil:** Die ID wird **einmalig bei der Anlage** vergeben. Eine spätere
Namensänderung lässt die ID unverändert — bestehende Stempeldateien
verwaisen nicht.

### 2) Editor zeigt Klarnamen statt interner IDs

Die Cloud-Dateiauswahl im Editor löst die Benutzer-ID jeder
PIF-Datei über die Nutzerliste (`lgc_users`) zum Anzeigenamen auf:

```
2026-05 – Leon Lied        (statt: 2026-05 – u33b7561e-…)
```

Ist eine ID lokal nicht bekannt, wird sie als Fallback weiterhin roh
angezeigt — nichts verschwindet.

## Migration

Die zwei letzten verbliebenen UUID-Bestands-IDs in der Cloud wurden
einmalig bereinigt:

- ein aktiver Nutzer auf seinen Namens-Slug umgestellt (Nutzerliste +
  zugehörige PIF-Datei umbenannt, Inhalt/Zeiten unverändert),
- ein ausgemusterter Testaccount samt PIF entfernt.

Für beide wurden Tombstones gesetzt, damit alle Geräte beim nächsten
Sync sauber konvergieren. Es ist **keine** Aktion an den Geräten nötig.

## Service Worker

`CACHE_NAME` wird automatisch aus `APP_VERSION` abgeleitet:
`lgc-shell-v1.4.1`. Beim nächsten Laden aktualisiert sich die PWA.

## Bekannte Einschränkungen

- Die ID-Vergabe leitet sich aus dem Namen ab; bei zwei Personen mit
  exakt gleichem Namen entsteht ein nummeriertes Suffix (`_2`). Das ist
  beabsichtigt und hält die IDs eindeutig und stabil.
