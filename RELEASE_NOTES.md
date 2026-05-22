# Release Notes – LifeguardClock v1.2.9

## Admin-Passwort-Sperre persistiert über Seitenreload

---

## Überblick

Nach 3 falschen Admin-Passwort-Eingaben wurde die 5-Minuten-Sperre nur im
Arbeitsspeicher gehalten. Ein einfaches Neuladen der Seite (F5 oder
Tab-Schließen/Öffnen) setzte die Sperre zurück — die Rate-Limiting-Logik
war damit wirkungslos gegen einen Angreifer mit Tablet-Zugang.

Die Sperre wird nun in localStorage gespeichert und beim Laden
wiederhergestellt. Abgelaufene Einträge werden beim Start automatisch
bereinigt.

---

## Änderungen im Detail

### `lifeguardclock.js`

**Neuer Schlüssel:** `lgc_admin_pw_lock` (localStorage)

**Initialisierung** (statt `let _adminPwLockUntil = 0`):
```js
const ADMIN_PW_LOCK_KEY = 'lgc_admin_pw_lock';
let _adminPwLockUntil = (() => {
  const stored = parseInt(localStorage.getItem(ADMIN_PW_LOCK_KEY) || '0', 10);
  const val = isNaN(stored) ? 0 : stored;
  if (val > 0 && val <= Date.now()) { localStorage.removeItem(ADMIN_PW_LOCK_KEY); return 0; }
  return val;
})();
```

**Bei Sperrung:** `localStorage.setItem(ADMIN_PW_LOCK_KEY, String(_adminPwLockUntil))`

**Bei erfolgreichem Login:** `localStorage.removeItem(ADMIN_PW_LOCK_KEY)` + `_adminPwLockUntil = 0`

### Nicht geändert (CSP)

`object-src 'none'` und `base-uri 'none'` waren bereits in allen vier
produktiven HTML-Dateien vorhanden. `frame-ancestors` ist nur über
HTTP-Response-Header wirksam (Meta-CSP ignoriert diese Direktive) und
wird daher nicht in den HTML-Dateien ergänzt.

---

## Datenmigration

**Keine.** Bestehende Daten bleiben unverändert.

---

## Service Worker

- `CACHE_NAME` auf `lgc-shell-v34` erhöht.

## Version

- `APP_VERSION = '1.2.9'`
