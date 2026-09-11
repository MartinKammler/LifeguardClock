# Release Notes – LifeguardClock v1.5.3

## Service Worker räumt nur noch eigene Caches auf

---

Kleines Fehlerbehebungs-Release. Keine Konfigurationsänderung nötig, keine Datenmigration.

## Was behoben ist

Beim Wechsel auf eine neue Version räumt der Service Worker die Caches der Vorversion ab.
Bisher löschte er dabei **jeden** Cache außer dem aktuellen. Der Cache-Speicher eines
Browsers gilt aber je Herkunft, nicht je Pfad: Unter `martinkammler.github.io` liegen
LifeguardClock und LifeguardCount auf derselben Herkunft. Wer beide Apps installiert hatte,
verlor bei jedem LifeguardClock-Update den Offline-Cache von LifeguardCount — und
umgekehrt, bis LifeguardCount 0.1.1 denselben Fehler behob.

Jetzt löscht LifeguardClock nur noch Caches, deren Name mit `lgc-shell-` beginnt.

## Service Worker

Neuer Cache-Name: `lgc-shell-v1.5.3`. Beim nächsten Start lädt der Browser die neue
Version wie gewohnt.

## Tests

`tests/test_sw.html` hat eine neue Suite „Cache-Aufräumen (activate)" mit drei Tests:
alte eigene Caches werden gelöscht, der aktuelle bleibt, fremde Caches derselben
Herkunft bleiben unberührt. Alle 859 Tests der fünf Suiten laufen grün.

## Bekannte Einschränkungen

Keine neuen.
