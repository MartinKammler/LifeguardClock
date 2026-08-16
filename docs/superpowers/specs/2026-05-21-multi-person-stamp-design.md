# Design: Mehrpersonen-Stempelung im Editor

**Datum:** 2026-05-21  
**Status:** Approved  
**Scope:** `editor.html`, `editor-app.js`

---

## Ziel

Das bestehende Add-Modal im Editor soll es ermöglichen, ein Stempelpaar oder einen Einzeleintrag für **mehrere Personen gleichzeitig** anzulegen — statt bisher immer nur für eine.

---

## UI / Modal

Das Personen-Feld im `modal-add` wird von einem Texteingabefeld (`<input id="add-nutzer">`) auf ein **scrollbares Checkbox-Panel** umgestellt. Es gibt keine Umschaltoption — das Panel ist immer aktiv.

### Skizze

```
┌─────────────────────────────────────────┐
│  Neues Eintragspaar                     │
│  ┌──────────────────────────────────┐   │
│  │  [Paar]  [Einzeleintrag]         │   │
│  └──────────────────────────────────┘   │
│                                         │
│  Personen         [Alle]  [Keine]       │
│  ┌──────────────────────────────────┐   │
│  │ ☑ Anna Müller                    │   │
│  │ ☐ Ben Schmidt                    │   │
│  │ ☑ Clara Weber                    │   │
│  │ ☐ David Klein                    │   │
│  └──────────────────────────────────┘   │
│                                         │
│  Typ     [Anwesenheit ▾]                │
│  Von     [2026-05-21  08:00]            │
│  Bis     [2026-05-21  12:00]            │
│  Dauer:  4:00 h                         │
│                                         │
│           [Abbrechen]  [Hinzufügen]     │
└─────────────────────────────────────────┘
```

### Verhalten beim Öffnen

- Liste wird aus `getKnownPersons()` befüllt (CONFIG.defaultUsers + alle Personen im geladenen Log)
- Ist ein Personenfilter aktiv → diese Person vorgehakt, alle anderen abgehakt
- Kein Filter aktiv → alle abgehakt
- **Alle**-Button: alle Checkboxen angehakt
- **Keine**-Button: alle Checkboxen abgehakt

### Validierung

- Mindestens eine Checkbox muss angehakt sein
- Bei keiner Auswahl: Toast `Bitte mindestens eine Person auswählen.`

---

## Datenfluss & Logik

Der Confirm-Handler iteriert über alle ausgewählten Personen und ruft die bestehenden Funktionen auf:

```
für jede ausgewählte Person:
  if addMode === 'pair':
    addPair(person, typ, vonIso, bisIso)
  else:
    addSingle(person, typ, aktion, zeitstempel)
```

### Invarianten

- `addPair()` und `addSingle()` bleiben **vollständig unverändert**
- Anwesenheits-Autoergänzung (`planAnwesenheitCoverage`, früher `_anwesenheitNeeded`) wird pro Person unabhängig ausgeführt
- Cross-Monat PIF-Writes laufen pro Person unabhängig (bestehende Logik in `addPair`)
- Jeder `addPair`/`addSingle`-Aufruf erzeugt einen separaten Undo-Schritt (bestehendes Verhalten von `commit()`)

### Toast

- 1 Person ausgewählt: bisheriges Verhalten (ggf. `Anwesenheit automatisch ergänzt`)
- Mehrere Personen: `N Personen hinzugefügt` (kein Anwesenheits-Hinweis, um Toast nicht zu überladen)

---

## Konkrete Code-Änderungen

### `editor.html`

Im `modal-add`: Das `<div class="form-row">` mit `<input id="add-nutzer">` wird ersetzt durch:

```html
<div class="form-row">
  <label>Personen</label>
  <div style="display:flex; gap:6px; margin-bottom:4px">
    <button type="button" class="btn btn-sm" id="add-select-all">Alle</button>
    <button type="button" class="btn btn-sm" id="add-select-none">Keine</button>
  </div>
  <div id="add-persons-list" style="
    max-height:160px; overflow-y:auto;
    background:var(--bg3); border:1px solid var(--border);
    border-radius:8px; padding:6px 10px;
    display:flex; flex-direction:column; gap:4px;">
  </div>
</div>
```

Der `<datalist id="known-persons-list">` bleibt im DOM (wird von der Inline-Edit-Zeile weiterverwendet).

### `editor-app.js`

| Funktion | Änderung |
|---|---|
| `openAddModal()` | Ruft `populatePersonsList()` statt `add-nutzer` zu befüllen |
| `populatePersonsList()` | **neu** — befüllt `#add-persons-list` mit Checkboxen, Pre-check-Logik |
| Add-Confirm-Handler | Liest Checkboxen statt `add-nutzer.value`, iteriert, sammelt Toast |
| `addPair()` | unverändert |
| `addSingle()` | unverändert |

#### `populatePersonsList()` — Pseudocode

```js
function populatePersonsList() {
  const persons = getKnownPersons();
  const container = document.getElementById('add-persons-list');
  container.innerHTML = persons.map(name => {
    const checked = filterPerson === name ? ' checked' : '';
    return `<label style="display:flex;gap:8px;align-items:center;cursor:pointer">
      <input type="checkbox" value="${escHtml(name)}"${checked}>
      ${escHtml(name)}
    </label>`;
  }).join('');
}
```

#### Confirm-Handler — Pseudocode

```js
const checked = [...document.querySelectorAll('#add-persons-list input[type=checkbox]:checked')]
  .map(cb => cb.value);
if (checked.length === 0) { showToast('Bitte mindestens eine Person auswählen.'); return; }

document.getElementById('modal-add').close();

for (const nutzer of checked) {
  if (addMode === 'single') {
    addSingle(nutzer, typ, aktion, localInputToIso(ts));
  } else {
    addPair(nutzer, typ, localInputToIso(von), localInputToIso(bis));
  }
}

if (checked.length > 1) showToast(`${checked.length} Personen hinzugefügt`);
```

---

## Nicht im Scope

- Kein neues Modal
- Keine Änderung an `addPair` / `addSingle`
- Keine Gruppen-History (einzelne Undo-Schritte bleiben)
- Keine Änderung am Timeline- oder Validierungs-Panel
- Kein Sonderfall für unbekannte Personen (nur Personen aus `getKnownPersons()`)
