# Release Notes – LifeguardClock v1.2.4

## Hotfix: „Meine Stunden" zeigte fälschlich überall 0,0h

---

## Überblick

In v1.2.3 wurde „Meine Stunden" auf Cloud-Jahresdaten umgestellt. Auf produktiven
Accounts erschien danach in der Übersicht für alle Typen „0,0h", obwohl PIF-Daten
in der Cloud vorhanden waren.

---

## Ursache

`computeHoursFromPIFs` filterte die geladenen PIF-Einträge zusätzlich mit
`e.nutzer === currentUser.name`. Die PIF-Dateien sind aber bereits über die
URL `lgc_pif_<userId>_<month>.json` strikt einem Nutzer zugeordnet — der zusätzliche
Namensfilter war redundant und wurde bei jeder Abweichung (Sonderzeichen,
Whitespace, nachträgliche Umbenennung des Anzeigenamens) zur Falle: alle
Einträge wurden weggefiltert.

---

## Fix

Der Namensfilter wurde entfernt. Die userId-basierte URL-Zuordnung allein stellt
weiterhin sicher, dass jede:r Nutzer:in nur die eigenen Stunden sieht. Tests
wurden entsprechend angepasst.

---

## Service Worker

- `CACHE_NAME` auf `lgc-shell-v29` erhöht (damit Geräte die neue `lifeguardclock.js`
  auch tatsächlich laden).

## Version

- `APP_VERSION = '1.2.4'`
