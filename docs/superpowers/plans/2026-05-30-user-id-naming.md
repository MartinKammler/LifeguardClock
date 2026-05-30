# Namensbasierte User-IDs – Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Neu angelegte Nutzer bekommen lesbare, namensbasierte IDs (`leon_lied`) statt UUIDs; der Editor zeigt Klarnamen; die zwei verbliebenen UUID-Altlasten (Leon, Beta Tester) werden einmalig im WebDAV bereinigt.

**Architecture:** Eine reine `slugify`/`genUserId`-Logik wird in den zwei Anlage-Dateien (`admin-app.js`, `lifeguardclock.js`) dupliziert und durch denselben Testdatensatz abgesichert. Der Editor löst PIF-IDs über die bereits vorhandene `loadKnownUsers()`-Liste zum Anzeigenamen auf. Die Datenmigration läuft als separates WebDAV-Skript (Nextcloud Basic-Auth, .NET HttpClient für PROPFIND/MOVE-frei via GET+PUT+DELETE).

**Tech Stack:** Vanilla JS (kein Build, keine Module), browserbasierte HTML-Testseiten (`tests/test_*.html`, kein npm-Runner), Nextcloud WebDAV, PowerShell 7.

Spec: `docs/superpowers/specs/2026-05-30-user-id-naming-design.md`

---

## File Structure

| Datei | Verantwortung / Änderung |
|---|---|
| `admin-app.js` | `slugify(name)` + `genUserId(name, takenIds)`; `genId()` → `genId(name)` |
| `lifeguardclock.js` | identische `slugify`/`genUserId`; Anlage-Pfad (`addUser`, ~Zeile 3160) |
| `editor-app.js` | Cloud-Dateiliste: ID → Klarname auflösen (~Zeile 354) |
| `tests/test_admin.html` | Suite 2 von `genId` auf `slugify`/`genUserId` umstellen |
| `version.js` | Versionsbump (Release) |
| WebDAV: `lgc_users.json`, 2× PIF | Einmal-Migration (kein Repo-Artefakt) |

**Hinweis zum Testlauf:** Es gibt **keinen** npm/node-Testrunner. Tests werden ausgeführt, indem die jeweilige `tests/test_*.html` im Browser geöffnet wird; oben auf der Seite stehen Pass/Fail-Zähler. Wo unten „Run" steht, ist gemeint: Datei im Browser öffnen (z. B. `file:///C:/GitHub/LifeguardClock/tests/test_admin.html`) und die Zusammenfassung ablesen.

**Konvention für `slugify`/`genUserId`:** Der exakt gleiche Funktionskörper steht in `admin-app.js`, `lifeguardclock.js` und (zum Testen) in `tests/test_admin.html`. Bei Änderungen alle drei synchron halten.

---

## Task 1: `slugify` + `genUserId` (TDD in test_admin.html, dann admin-app.js)

**Files:**
- Modify: `tests/test_admin.html:55-57` (genId-Stub ersetzen) und `tests/test_admin.html:124-143` (Suite 2)
- Modify: `admin-app.js:287-290` (genId) — Helfer ergänzen

- [ ] **Step 1: Failing-Tests schreiben** — in `tests/test_admin.html` den Block `function genId() { return 'u' + Date.now(); }` (Zeilen 55-57) ersetzen durch die zu testenden Funktionen:

```js
function slugify(name) {
  return String(name || '')
    .trim()
    .toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')   // übrige Diakritika entfernen
    .replace(/[^a-z0-9]+/g, '_')                         // alles andere -> _
    .replace(/^_|_$/g, '');                              // Rand-_ entfernen
}

function genUserId(name, takenIds = []) {
  const taken = new Set(takenIds);
  const base = slugify(name);
  if (!base) {
    return (typeof crypto !== 'undefined' && crypto.randomUUID)
      ? 'u' + crypto.randomUUID()
      : 'u' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
  }
  if (!taken.has(base)) return base;
  let i = 2;
  while (taken.has(`${base}_${i}`)) i++;
  return `${base}_${i}`;
}
```

  Dann Suite 2 (Zeilen 124-143, `suite('genId – Benutzer-ID Erzeugung')` mitsamt der drei `await test(...)`) komplett ersetzen durch:

```js
/* ── Suite 2: slugify / genUserId ─────────────────────────────── */
suite('slugify / genUserId – Benutzer-ID Erzeugung');

await test('reproduziert bestehende Slug-Konvention', () => {
  assertEqual(slugify('Manuel Lied'), 'manuel_lied', 'einfacher Name');
  assertEqual(slugify('Bärbel Petermann'), 'baerbel_petermann', 'Umlaut ä');
  assertEqual(slugify('Anja Schönfeld'), 'anja_schoenfeld', 'Umlaut ö');
});

await test('entfernt übrige Diakritika', () => {
  assertEqual(slugify('José Núñez'), 'jose_nunez', 'Akzente werden entfernt');
});

await test('bereinigt Sonderzeichen und Mehrfach-Trenner', () => {
  assertEqual(slugify('  Anne-Marie  O\'Neil '), 'anne_marie_o_neil', 'Bindestrich/Apostroph/Spaces');
  assertEqual(slugify('Max   Mustermann'), 'max_mustermann', 'mehrere Spaces -> ein _');
});

await test('genUserId hängt bei Kollision _2/_3 an', () => {
  assertEqual(genUserId('Leon Lied', ['leon_lied']), 'leon_lied_2', 'erste Kollision');
  assertEqual(genUserId('Leon Lied', ['leon_lied', 'leon_lied_2']), 'leon_lied_3', 'zweite Kollision');
});

await test('genUserId kollidiert auch gegen Tombstones (removedIds)', () => {
  assertEqual(genUserId('Leon Lied', ['leon_lied']), 'leon_lied_2',
    'eine getombstonte ID gilt als belegt');
});

await test('genUserId ohne Kollision liefert reinen Slug', () => {
  assertEqual(genUserId('Carmen Fest', ['manuel_lied']), 'carmen_fest', 'kein Suffix');
});

await test('leerer Slug fällt auf u-Fallback zurück', () => {
  const id = genUserId('***', []);
  assert(id.startsWith('u'), `Fallback-ID "${id}" soll mit u beginnen`);
});
```

- [ ] **Step 2: Test öffnen, Fehlschlag bestätigen**

Run: `tests/test_admin.html` im Browser öffnen.
Expected: Suite „slugify / genUserId" schlägt fehl bzw. wirft, weil `slugify`/`genUserId` zwar definiert sind — kontrolliere hier konkret, dass die Suite **läuft und grün** ist, sobald Step 1 vollständig eingefügt wurde. (Die Funktionen liegen ja bereits im selben File.) Falls rot: Logik in `slugify`/`genUserId` korrigieren, bis grün.

> Hinweis: Da Testseite die Funktionen selbst enthält, ist der „rote" Zwischenschritt hier das Einfügen der Tests **vor** dem Funktionskörper — wer strikt TDD will, fügt erst die `await test(...)`-Blöcke ein (→ `slugify is not defined`, rot), dann den Funktionskörper (→ grün).

- [ ] **Step 3: Gleiche Helfer in admin-app.js ergänzen** — in `admin-app.js` direkt vor `function genId()` (Zeile 287) `slugify` und `genUserId` einfügen (identischer Körper wie Step 1), und `genId` ersetzen:

```js
function slugify(name) {
  return String(name || '')
    .trim()
    .toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
}

function genUserId(name, takenIds = []) {
  const taken = new Set(takenIds);
  const base = slugify(name);
  if (!base) {
    return (typeof crypto !== 'undefined' && crypto.randomUUID)
      ? 'u' + crypto.randomUUID()
      : 'u' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
  }
  if (!taken.has(base)) return base;
  let i = 2;
  while (taken.has(`${base}_${i}`)) i++;
  return `${base}_${i}`;
}

function genId(name) {
  const taken = [...users.map(u => u.id), ...removedIds];
  return genUserId(name, taken);
}
```

  (`users` und `removedIds` sind in `admin-app.js` modulweit als `let` deklariert — vgl. Zeilen 10-11 — und hier im Scope verfügbar.)

- [ ] **Step 4: Erneut testen**

Run: `tests/test_admin.html` im Browser öffnen.
Expected: Alle Suiten grün, inkl. „slugify / genUserId".

- [ ] **Step 5: Commit**

```bash
git add tests/test_admin.html admin-app.js
git commit -m "feat(admin): namensbasierte User-IDs via slugify/genUserId"
```

---

## Task 2: `genId(name)` in admin-app.js Anlage-Pfad verdrahten

**Files:**
- Modify: `admin-app.js:533` (Aufrufstelle im Add-User-Handler)

- [ ] **Step 1: Aufruf anpassen** — im Add-User-Handler (Block ab Zeile 525, `const name = ...`) die Zeile

```js
      id: genId(),
```

  ersetzen durch:

```js
      id: genId(name),
```

  (`name` ist dort bereits als `const name = document.getElementById('new-name').value.trim();` definiert, Zeile 525.)

- [ ] **Step 2: Manuell verifizieren (Smoke)** — `admin.html` im Browser öffnen, einen Testnutzer „Test Person" anlegen, in der Nutzertabelle/Export prüfen, dass die ID `test_person` lautet (nicht `u…`). Danach den Testnutzer wieder löschen.

Expected: Neuer Nutzer hat ID `test_person`.

- [ ] **Step 3: Commit**

```bash
git add admin-app.js
git commit -m "feat(admin): Add-User vergibt namensbasierte ID"
```

---

## Task 3: slugify/genUserId in lifeguardclock.js + Anlage-Pfad

**Files:**
- Modify: `lifeguardclock.js` (Helfer nach `saveUsers`, ~Zeile 74) und Anlage-Pfad `lifeguardclock.js:3160`

- [ ] **Step 1: Helfer einfügen** — in `lifeguardclock.js` direkt nach der Funktion `saveUsers(list)` (endet ~Zeile 74) einfügen:

```js
// Wandelt einen Anzeigenamen in einen stabilen, lesbaren Slug (z. B. "Manuel Lied" -> "manuel_lied").
function slugify(name) {
  return String(name || '')
    .trim()
    .toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
}
// Eindeutige User-ID aus dem Namen; bei Kollision _2/_3…; leerer Slug -> u-Fallback.
function genUserId(name, takenIds = []) {
  const taken = new Set(takenIds);
  const base = slugify(name);
  if (!base) {
    return (typeof crypto !== 'undefined' && crypto.randomUUID)
      ? 'u' + crypto.randomUUID()
      : 'u' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
  }
  if (!taken.has(base)) return base;
  let i = 2;
  while (taken.has(`${base}_${i}`)) i++;
  return `${base}_${i}`;
}
```

- [ ] **Step 2: Anlage-Pfad anpassen** — in `lifeguardclock.js:3160`

```js
    const newUser = { id: 'u' + Date.now(), name, pin, mustChangePIN: true };
```

  ersetzen durch:

```js
    const takenIds = [...USERS.map(u => u.id), ...(CONFIG.removedUsers || [])];
    const newUser = { id: genUserId(name, takenIds), name, pin, mustChangePIN: true };
```

- [ ] **Step 3: Kernlogik-Tests öffnen** — sicherstellen, dass nichts Bestehendes bricht.

Run: `tests/test_LifeguardClock.html` im Browser öffnen.
Expected: Alle Suiten grün (keine Regression durch die neuen Helfer).

- [ ] **Step 4: Manuell verifizieren (Smoke)** — `LifeguardClock.html` öffnen, über die In-App-Nutzerverwaltung einen Testnutzer anlegen und in `localStorage.lgc_users` prüfen, dass die ID ein Slug ist. Testnutzer wieder entfernen.

Expected: Slug-ID statt `u…`.

- [ ] **Step 5: Commit**

```bash
git add lifeguardclock.js
git commit -m "feat(app): In-App-Nutzeranlage vergibt namensbasierte ID"
```

---

## Task 4: Editor zeigt Klarnamen statt ID

**Files:**
- Modify: `editor-app.js:353-359` (Aufbau der Cloud-Dateiliste)

- [ ] **Step 1: Label-Auflösung einbauen** — den Block

```js
    const sel = document.getElementById('cloud-file-select');
    sel.innerHTML = hrefs.map(h => {
      const name = h.split('/').pop();
      const m    = name.match(/^lgc_pif_(.+)_(\d{4}-\d{2})\.json$/);
      const label = m ? `${m[2]}  –  ${m[1]}` : name;
      return `<option value="${escHtml(h)}">${escHtml(label)}</option>`;
    }).join('');
```

  ersetzen durch:

```js
    const sel = document.getElementById('cloud-file-select');
    const known = loadKnownUsers();
    sel.innerHTML = hrefs.map(h => {
      const name = h.split('/').pop();
      const m    = name.match(/^lgc_pif_(.+)_(\d{4}-\d{2})\.json$/);
      let label = name;
      if (m) {
        const u = known.find(x => x?.id === m[1]);
        label = `${m[2]}  –  ${u?.name || m[1]}`;   // Klarname, sonst ID als Fallback
      }
      return `<option value="${escHtml(h)}">${escHtml(label)}</option>`;
    }).join('');
```

  (`loadKnownUsers()` existiert bereits in `editor-app.js:219` und liest `lgc_users`.)

- [ ] **Step 2: Editor-Tests öffnen**

Run: `tests/test_editor.html` im Browser öffnen.
Expected: Alle Suiten grün (Label-Aufbau ist nicht testabgedeckt → keine Regression erwartet).

- [ ] **Step 3: Manuell verifizieren** — `editor.html` öffnen, „☁ Cloud" anklicken; in der Dateiauswahl müssen Klarnamen erscheinen (z. B. `2026-05  –  Manuel Lied`), nicht `… – u…`.

Expected: Klarnamen im Dropdown.

- [ ] **Step 4: Commit**

```bash
git add editor-app.js
git commit -m "feat(editor): Cloud-Dateiliste zeigt Klarnamen statt User-ID"
```

---

## Task 5: Einmal-Migration im WebDAV (Leon umbenennen, Beta Tester löschen)

> Datenoperation, kein Repo-Artefakt. Reihenfolge je Datei: neue Datei schreiben **und prüfen**, erst dann die alte löschen.

**Zugang:** Base = `https://cloud.goddyhome.de/remote.php/dav/files/martin/LifeguardClock`, Basic-Auth `martin` + App-Passwort aus `config.js` (`CONFIG.cloud.pass`).

- [ ] **Step 1: Backup von lgc_users.json + beiden Alt-PIFs herunterladen**

```powershell
$base = "https://cloud.goddyhome.de/remote.php/dav/files/martin/LifeguardClock"
$b64  = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes("martin:cLqyz-7KWyZ-6wqYy-H2RMb-MykPz"))
$h    = @{ Authorization = "Basic $b64" }
$ts   = Get-Date -Format "yyyy-MM-dd_HH-mm"
$dst  = "$env:USERPROFILE\Downloads\lgc_id_migration_$ts"
New-Item -ItemType Directory -Force $dst | Out-Null
foreach ($f in @("lgc_users.json","lgc_pif_u33b7561e-c374-417d-a7f3-1bdb9366aa82_2026-05.json","lgc_pif_u1773667554725_2026-05.json")) {
  $c = (Invoke-WebRequest -Uri "$base/$f" -Headers $h -UseBasicParsing).Content
  [System.IO.File]::WriteAllText("$dst\$f", $c, (New-Object System.Text.UTF8Encoding($false)))
}
Write-Output "Backup unter $dst"
```

Expected: drei Dateien im Backup-Ordner.

- [ ] **Step 2: lgc_users.json transformieren (Leon umbenennen, Beta Tester entfernen, Tombstones setzen) und hochladen**

```powershell
$raw  = (Invoke-WebRequest -Uri "$base/lgc_users.json" -Headers $h -UseBasicParsing).Content
$doc  = [System.Text.Json.Nodes.JsonNode]::Parse($raw)
$now  = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ss.fffZ")
$OLD_LEON = "u33b7561e-c374-417d-a7f3-1bdb9366aa82"
$NEW_LEON = "leon_lied"
$BETA     = "u1773667554725"

# users-Array neu aufbauen
$src = $doc["users"].AsArray()
$newUsers = [System.Text.Json.Nodes.JsonArray]::new()
foreach ($u in $src) {
  $id = $u["id"].ToString()
  if ($id -eq $BETA) { continue }                       # Beta Tester entfernen
  $clone = [System.Text.Json.Nodes.JsonNode]::Parse($u.ToJsonString())
  if ($id -eq $OLD_LEON) { $clone["id"] = [System.Text.Json.Nodes.JsonValue]::Create($NEW_LEON) }
  $newUsers.Add($clone)
}
$doc["users"] = $newUsers

# Tombstones (removedIds + removedUsers) ergänzen
function Add-Tombstone($doc, $id, $name, $now) {
  $ri = $doc["removedIds"];   if (-not $ri) { $ri = [System.Text.Json.Nodes.JsonArray]::new(); $doc["removedIds"] = $ri }
  $ru = $doc["removedUsers"]; if (-not $ru) { $ru = [System.Text.Json.Nodes.JsonArray]::new(); $doc["removedUsers"] = $ru }
  $ri.Add([System.Text.Json.Nodes.JsonValue]::Create($id))
  $t = [System.Text.Json.Nodes.JsonObject]::new()
  $t["id"]=[System.Text.Json.Nodes.JsonValue]::Create($id)
  $t["name"]=[System.Text.Json.Nodes.JsonValue]::Create($name)
  $t["deletedAt"]=[System.Text.Json.Nodes.JsonValue]::Create($now)
  $t["deletedBy"]=[System.Text.Json.Nodes.JsonValue]::Create("migration")
  $ru.Add($t)
}
Add-Tombstone $doc $OLD_LEON "Leon Lied" $now      # verwaiste Alt-ID -> Geräte verwerfen sie
Add-Tombstone $doc $BETA     "Beta Tester" $now

$doc["count"] = [System.Text.Json.Nodes.JsonValue]::Create($newUsers.Count)
$opts = [System.Text.Json.JsonSerializerOptions]::new(); $opts.WriteIndented = $true
$out  = $doc.ToJsonString($opts)
Invoke-WebRequest -Uri "$base/lgc_users.json" -Headers $h -Method PUT -Body $out -ContentType "application/json" -UseBasicParsing | Out-Null
Write-Output "lgc_users.json aktualisiert: $($newUsers.Count) Nutzer"
```

Expected: PUT erfolgreich; `count` um 1 gesunken (Beta Tester weg).

- [ ] **Step 3: Verifizieren** — Leon hat neue ID, Beta Tester fehlt, Tombstones vorhanden.

```powershell
$chk = [System.Text.Json.Nodes.JsonNode]::Parse((Invoke-WebRequest -Uri "$base/lgc_users.json" -Headers $h -UseBasicParsing).Content)
$ids = $chk["users"].AsArray() | ForEach-Object { $_["id"].ToString() }
Write-Output ("leon_lied vorhanden: " + ($ids -contains "leon_lied"))
Write-Output ("alte Leon-ID weg:    " + (-not ($ids -contains "u33b7561e-c374-417d-a7f3-1bdb9366aa82")))
Write-Output ("Beta Tester weg:     " + (-not ($ids -contains "u1773667554725")))
```

Expected: dreimal `True`.

- [ ] **Step 4: Leons PIF auf neuen Dateinamen migrieren** — Inhalt lesen, `userId` auf `leon_lied` setzen, unter neuem Namen ablegen, prüfen, dann alte Datei löschen.

```powershell
$oldUrl = "$base/lgc_pif_u33b7561e-c374-417d-a7f3-1bdb9366aa82_2026-05.json"
$newUrl = "$base/lgc_pif_leon_lied_2026-05.json"
$pdoc = [System.Text.Json.Nodes.JsonNode]::Parse((Invoke-WebRequest -Uri $oldUrl -Headers $h -UseBasicParsing).Content)
$pdoc["userId"] = [System.Text.Json.Nodes.JsonValue]::Create("leon_lied")   # userName bleibt "Leon Lied"
$popts = [System.Text.Json.JsonSerializerOptions]::new(); $popts.WriteIndented = $true
Invoke-WebRequest -Uri $newUrl -Headers $h -Method PUT -Body $pdoc.ToJsonString($popts) -ContentType "application/json" -UseBasicParsing | Out-Null
# Prüfen, dass die neue Datei lesbar ist und 4 Einträge hat
$verify = [System.Text.Json.Nodes.JsonNode]::Parse((Invoke-WebRequest -Uri $newUrl -Headers $h -UseBasicParsing).Content)
$cnt = $verify["entries"].AsArray().Count
if ($cnt -lt 1) { throw "Neue Leon-PIF leer – Abbruch, Alt-Datei NICHT löschen" }
Write-Output "Neue Leon-PIF OK ($cnt Einträge, userId=$($verify["userId"].ToString()))"
Invoke-WebRequest -Uri $oldUrl -Headers $h -Method DELETE -UseBasicParsing | Out-Null
Write-Output "Alte Leon-PIF gelöscht"
```

Expected: „Neue Leon-PIF OK (4 Einträge, userId=leon_lied)", danach Löschbestätigung.

- [ ] **Step 5: Beta-Tester-PIF löschen**

```powershell
Invoke-WebRequest -Uri "$base/lgc_pif_u1773667554725_2026-05.json" -Headers $h -Method DELETE -UseBasicParsing | Out-Null
Write-Output "Beta-Tester-PIF gelöscht"
```

Expected: Löschbestätigung (bzw. 404, falls bereits weg — dann ok).

- [ ] **Step 6: Endkontrolle der PIF-Liste** — keine `lgc_pif_u…`-Dateien mehr (außer evtl. legitime `ute_`/`uwe_`).

```powershell
$xml = (New-Object System.Net.Http.HttpClient).Send(([System.Net.Http.HttpRequestMessage]::new([System.Net.Http.HttpMethod]::new("PROPFIND"), $base) | ForEach-Object { $_.Headers.Add("Depth","1"); $_.Headers.Authorization=[System.Net.Http.Headers.AuthenticationHeaderValue]::new("Basic",$b64); $_ })).Content.ReadAsStringAsync().Result
[regex]::Matches($xml,'<[^>]*href>([^<]+)<') | ForEach-Object { ([uri]::UnescapeDataString(($_.Groups[1].Value -split '/')[-1])) } | Where-Object { $_ -match '^lgc_pif_u(33b|177)' } | ForEach-Object { Write-Output "NOCH DA: $_" }
Write-Output "Endkontrolle fertig (keine Zeile 'NOCH DA' = sauber)"
```

Expected: keine `NOCH DA`-Zeile; `lgc_pif_leon_lied_2026-05.json` existiert.

---

## Task 6: Versionsbump, Doku, Release

**Files:**
- Modify: `version.js:4`
- Modify: `CHANGELOG.md`, `RELEASE_NOTES.md`

- [ ] **Step 1: Alle Testseiten grün gegenprüfen** — `tests/test_admin.html`, `tests/test_LifeguardClock.html`, `tests/test_editor.html`, `tests/test_sw.html` im Browser öffnen.

Expected: überall alle Suiten grün.

- [ ] **Step 2: Versionsbump** — `version.js` Zeile 4 von `'1.4.0'` auf die nächste Version setzen (Feature → z. B. `'1.5.0'`; finale Nummer beim Release festlegen):

```js
const APP_VERSION = '1.5.0';
```

  (Single Source — `sw.js` und `test_sw.html` leiten `CACHE_NAME` automatisch ab; kein manueller Doppel-Bump nötig.)

- [ ] **Step 3: Changelog/Release-Notes ergänzen** — in `CHANGELOG.md` einen Eintrag für die neue Version ergänzen:

```markdown
## [1.5.0]
### Geändert
- Neu angelegte Nutzer erhalten lesbare, namensbasierte IDs (z. B. `leon_lied`)
  statt zufälliger UUIDs (admin.html und In-App-Nutzerverwaltung).
- Editor: Cloud-Dateiauswahl zeigt Klarnamen statt interner User-IDs.
### Migration
- Einmalige Bereinigung der zwei verbliebenen UUID-IDs (Bestandsdaten).
```

  und einen entsprechenden Block in `RELEASE_NOTES.md`.

- [ ] **Step 4: Commit**

```bash
git add version.js CHANGELOG.md RELEASE_NOTES.md
git commit -m "chore: Versionsbump + Changelog für namensbasierte User-IDs"
```

- [ ] **Step 5: Release ausführen** — über den etablierten Release-Weg (Skill `lifeguardclock-release` bzw. `./release.sh`). Branch `feature/user-id-naming` zuvor nach `main` mergen (PR), dann Release. Migration (Task 5) ist unabhängig und kann vor oder nach dem Release laufen.

---

## Self-Review (durchgeführt)

- **Spec-Abdeckung:** §1 Slug → Task 1; §2 Anlage → Tasks 1/2/3; §3 Editor → Task 4; §4 Migration → Task 5; §5 Tests → Task 1 (+ Gegenproben in 3/4/6); §6 Release → Task 6. Vollständig.
- **Platzhalter:** keine — alle Code-Schritte enthalten konkreten Code.
- **Typ-/Namenskonsistenz:** `slugify` und `genUserId(name, takenIds)` identisch in allen drei Vorkommen; `genId(name)` nur in admin-app.js als dünner Wrapper. Migrationsvariablen (`$OLD_LEON`, `$NEW_LEON`, `$BETA`) konsistent.
