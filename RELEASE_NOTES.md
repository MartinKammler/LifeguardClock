# Release Notes – LifeguardClock v1.3.1

## Editor: Speichern hängt nicht mehr ewig

---

## Überblick

Hotfix auf v1.3.0. Der „☁ Speichern"-Button im Editor konnte unbegrenzt im
Zustand „⏳ Speichere…" hängenbleiben, wenn die Nextcloud nicht innerhalb der
Browser-Default-Timeout antwortete. Ausgelöst wurde das durch einen
DB-Stau (`oc_activity`-Tabelle korrupt, Connection-Pool erschöpft), der
WebDAV-PUTs auf ≥ 30 Sekunden Antwortzeit getrieben hat — der Editor wartete
in dieser Zeit ohne sichtbares Feedback.

---

## Was geändert wurde

- **`editor-app.js – saveToCloud()`**: Der `fetch`-Aufruf erhält jetzt einen
  `AbortController`, der nach 20 Sekunden abbricht (`SAVE_TIMEOUT_MS = 20000`).
  Bei Timeout wird der Button wieder aktiviert und ein deutlicher Toast
  ausgegeben: *„Cloud antwortet nicht (>20s). Speichern evtl. trotzdem
  durchgegangen – nach Reload prüfen."*
- **Service Worker**: `CACHE_NAME` auf `lgc-shell-v37` erhöht.
- **`APP_VERSION = '1.3.1'`**.

---

## Wichtig zur Timeout-Meldung

Wenn der Editor mit dem Timeout-Toast abbricht, kann der Schreibvorgang trotzdem
serverseitig durchgegangen sein — das Verhalten haben wir während der
Server-Diagnose mehrfach reproduziert: curl meldete Timeout, die Datei landete
aber. Daher der Hinweis im Toast, nach einem Reload zu prüfen, ob die
Änderung tatsächlich gespeichert wurde.

---

## Datenmigration

**Keine.** Reine Client-Änderung.

---

## Restrisiken

- Andere Save-Pfade (`savePifHrefs` in der Validierung, `_saveEntriesToCloudPif`
  im Mehrpersonen-Modal, `runMonthCleanupCloud`) haben noch keinen Timeout.
  Sie sind seltener und werden separat im v1.4-Zyklus mit gehärtet.
- Der Cloud-Sync vom Tablet (`pushUserPif` in `lifeguardclock.js`) ist
  fire-and-forget mit `.catch(() => {})` und blockiert das Stempeln nicht — hier
  ist kein Timeout nötig.
