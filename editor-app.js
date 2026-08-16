/* editor-app.js – aus editor.html extrahiert (CSP-Migration) */
if (typeof CONFIG === 'undefined') window.CONFIG = undefined;
if (typeof ADMIN_CONFIG === 'undefined') window.ADMIN_CONFIG = undefined;

// ─── HTML-Escape ──────────────────────────────────────────────────────────────
function escHtml(s) {
  return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

// ─── Import-Validierung ───────────────────────────────────────────────────────
// WICHTIG: optionale Felder (auto, deleted, deletedAt, extend, ...) müssen
// durchgereicht werden. Wenn z.B. deleted hier gestripped würde, käme jeder
// Tombstone-Eintrag beim nächsten Editor-Reload wieder "lebendig" zurück.
function normalizeLogEntries(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.filter(e =>
    e && typeof e === 'object'
    && typeof e.nutzer === 'string' && e.nutzer
    && typeof e.typ === 'string'
    && typeof e.aktion === 'string' && (e.aktion === 'start' || e.aktion === 'stop')
    && typeof e.zeitstempel === 'string' && !isNaN(Date.parse(e.zeitstempel))
  ).map(e => {
    const fallbackId = (typeof crypto !== 'undefined' && crypto.randomUUID)
      ? crypto.randomUUID()
      : String(genId());
    return { ...e, id: e.id ?? fallbackId };
  });
}

// ─── State ────────────────────────────────────────────────────────────────────
let logData      = null;   // { version, exported, logicalDay, count, log }
let history      = [];     // undo stack: array of JSON strings
let histIdx      = -1;
let filterPerson = null;
let activeTab    = 'table';
let editingId    = null;   // id of row currently in inline edit mode
let cloudFileUrl   = null;   // URL der geladenen Cloud-Datei (null = lokal)
let cloudDirty     = false;  // true wenn ungespeicherte Änderungen gegenüber Cloud
let cloudIsPIF     = false;  // true wenn geladene Cloud-Datei ein PIF (lgc_pif_*) ist
let cloudSnapshot  = null;   // Kopie der Cloud-Einträge beim Load (für 3-way merge in saveToCloud)
let addMode        = 'pair'; // 'pair' | 'single'

// ─── Typ-Farb-Palette (passend zu LifeguardClock.html) ────────────────────────────
const COLOR_PALETTE = {
  blue:   { main: '#3b82f6', dim: 'rgba(59,130,246,.15)'  },
  green:  { main: '#22c55e', dim: 'rgba(34,197,94,.15)'   },
  amber:  { main: '#f59e0b', dim: 'rgba(245,158,11,.15)'  },
  orange: { main: '#fb923c', dim: 'rgba(251,146,60,.15)'  },
  red:    { main: '#ef4444', dim: 'rgba(239,68,68,.15)'   },
  lime:   { main: '#a3e635', dim: 'rgba(163,230,53,.15)'  },
  cyan:   { main: '#22d3ee', dim: 'rgba(34,211,238,.15)'  },
  violet: { main: '#8b5cf6', dim: 'rgba(139,92,246,.15)'  },
  pink:   { main: '#f472b6', dim: 'rgba(244,114,182,.15)' },
  grey:   { main: '#9ca3af', dim: 'rgba(156,163,175,.15)' },
};
const _FALLBACK_COLOR_ORDER = ['blue','amber','red','green','violet','orange','cyan','pink','lime','grey'];

// Stabiler Hash-Fallback: gleicher logType → immer gleiche Farbe
function _hashColor(str) {
  let h = 5381;
  for (let i = 0; i < str.length; i++) h = (h * 33 ^ str.charCodeAt(i)) >>> 0;
  return COLOR_PALETTE[_FALLBACK_COLOR_ORDER[h % 5]];
}

// Dynamisch aus CONFIG.types aufgebaut; wird bei jedem Laden erweitert
let _TYPES   = [];   // [{ logType, label, main, dim }, …]
let _TYPE_MAP = {};  // logType → { logType, label, main, dim }

function buildTypeMaps() {
  const seen = new Set();
  const result = [];

  // 1. Aus lgc_type_config (localStorage, gesetzt von LifeguardClock.html),
  //    dann lgc_cloud_types (direkte Cloud-Quelle), dann CONFIG.types als Fallback
  let _cfgTypes = null;
  try {
    const stored = JSON.parse(localStorage.getItem('lgc_type_config') || '[]');
    if (stored.length > 0) _cfgTypes = stored;
  } catch (e) {}
  if (!_cfgTypes) {
    try {
      const cloud = JSON.parse(localStorage.getItem('lgc_cloud_types') || '[]');
      if (cloud.length > 0) _cfgTypes = cloud.filter(t => !t.disabled);
    } catch (e) {}
  }
  if (!_cfgTypes) {
    try { if (Array.isArray(CONFIG?.types)) _cfgTypes = CONFIG.types.filter(t => !t.disabled); } catch(e) {}
  }
  if (_cfgTypes) {
    _cfgTypes.forEach((t, i) => {
      const c = COLOR_PALETTE[t.color] || _hashColor(t.logType);
      result.push({ logType: t.logType, label: t.label, main: c.main, dim: c.dim });
      seen.add(t.logType);
    });
  }

  // 2. Typen im geladenen Log, die nicht in CONFIG stehen (Alt-Daten)
  if (logData?.log) {
    [...new Set(logData.log.filter(e => !e.deleted).map(e => e.typ))].filter(Boolean).forEach(lt => {
      if (seen.has(lt)) return;
      const c = _hashColor(lt);
      result.push({ logType: lt, label: lt, main: c.main, dim: c.dim });
      seen.add(lt);
    });
  }

  // 3. Minimal-Fallback (kein config.js, leere Datei)
  if (result.length === 0) {
    [['anwesenheit','Anwesenheit','blue'],
     ['wachstunde_ehrenamtlich','Wachstunden','amber'],
     ['sanitätsstunde','Sanitätsstunden','red']].forEach(([lt, lbl, col]) => {
      const c = COLOR_PALETTE[col];
      result.push({ logType: lt, label: lbl, main: c.main, dim: c.dim });
    });
  }

  _TYPES   = result;
  _TYPE_MAP = {};
  _TYPES.forEach(t => { _TYPE_MAP[t.logType] = t; });
}

function populateTypSelect() {
  const sel = document.getElementById('add-typ');
  sel.innerHTML = _TYPES.map(t =>
    `<option value="${escHtml(t.logType)}">${escHtml(t.label)}</option>`
  ).join('');
}

// ─── Utils ────────────────────────────────────────────────────────────────────
function genId() { return Date.now() + Math.random(); }
let _editorToastTimer = null;
function showToast(msg) {
  const el = document.getElementById('toast');
  if (!el) { console.warn('[editor]', msg); return; }
  el.textContent = msg;
  el.classList.add('visible');
  if (_editorToastTimer) clearTimeout(_editorToastTimer);
  _editorToastTimer = setTimeout(() => el.classList.remove('visible'), 3200);
}
function sameEntryId(a, b) { return String(a) === String(b); }

// ─── PIF / Monats-Helpers ─────────────────────────────────────────────────────
function monthFromIso(iso) { return iso ? String(iso).slice(0, 7) : ''; }

// Logischer Monat (dayBoundaryHour-aware) — Spiegel von lifeguardclock.js.
// Stempel zwischen 00:00 und dayBoundaryHour zählen zum Vortag bzw. Vormonat.
function logicalMonthFromIso(iso) {
  if (!iso) return null;
  const d = new Date(iso);
  if (isNaN(d)) return null;
  const boundary = (typeof CONFIG !== 'undefined' && CONFIG?.dayBoundaryHour) ?? 4;
  if (d.getHours() < boundary) d.setDate(d.getDate() - 1);
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}`;
}

// Extrahiert YYYY-MM aus einem PIF-Dateinamen oder -Pfad (lgc_pif_<id>_YYYY-MM.json)
function pifMonthFromKey(key) {
  const m = String(key).match(/lgc_pif_.+_(\d{4}-\d{2})\.json$/);
  return m ? m[1] : '';
}
// Extrahiert userId aus einem PIF-Dateinamen oder -Pfad
function pifUserIdFromKey(key) {
  const m = String(key).match(/lgc_pif_(.+)_\d{4}-\d{2}\.json$/);
  return m ? m[1] : '';
}

function buildPifOutput(pif) {
  const entries = pif.entries || [];
  return { ...pif, exported: new Date().toISOString(), count: entries.length };
}
function getEntryById(id) {
  return logData?.log?.find(e => sameEntryId(e.id, id));
}
function markDirty() {
  if (!cloudFileUrl) return;
  cloudDirty = true;
  syncCloudSaveBtn();
}

function isoToLocalInput(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const pad = n => String(n).padStart(2,'0');
  return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function localInputToIso(local) {
  if (!local) return '';
  return new Date(local).toISOString();
}

function fmtMs(ms) {
  if (!ms || ms < 0) return '—';
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  return h > 0 ? `${h}:${String(m).padStart(2,'0')} h` : `${m} min`;
}
function fmtDatetime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleDateString('de-DE', { day:'2-digit', month:'2-digit' }) + ' ' +
         d.toLocaleTimeString('de-DE', { hour:'2-digit', minute:'2-digit' });
}
function fmtTime(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleTimeString('de-DE', { hour:'2-digit', minute:'2-digit' });
}

// ─── Personen (lgc_users / config.js + geladene Datei) ────────────────────────
function getKnownPersons() {
  const names = new Set();
  loadKnownUsers().forEach(u => u?.name && names.add(u.name));
  logData?.log?.forEach(e => e.nutzer && names.add(e.nutzer));
  return [...names].sort();
}

// Liefert die bekannte Nutzerliste: bevorzugt aus localStorage (lgc_users — von der
// Hauptapp/Admin synchronisierte Variante von lgc_users.json), Fallback auf CONFIG.defaultUsers.
function loadKnownUsers() {
  try {
    const arr = JSON.parse(localStorage.getItem('lgc_users') || 'null');
    if (Array.isArray(arr) && arr.length) return arr;
  } catch {}
  if (typeof CONFIG !== 'undefined' && Array.isArray(CONFIG?.defaultUsers)) return CONFIG.defaultUsers;
  return [];
}

// Lädt lgc_users.json einmalig aus der Cloud (wenn Credentials vorhanden) und cached
// das Ergebnis in localStorage, damit nutzerToUserId zuverlässig mappen kann.
async function refreshUsersFromCloud() {
  const creds = getCloudCreds();
  if (!creds) return;
  try {
    const r = await fetch(`${cloudDavBase(creds)}/lgc_users.json`,
      { headers: { Authorization: cloudAuth(creds) }, cache: 'no-store' });
    if (!r.ok) return;
    const data = await r.json();
    if (Array.isArray(data?.users)) {
      localStorage.setItem('lgc_users', JSON.stringify(data.users));
    }
  } catch {}
}

// Mappt Display-Name (nutzer) auf userId (lowercase) für PIF-Dateinamen.
// Nutzt zuerst lgc_users (Cloud-kanonisch), fällt sonst auf eine deterministische
// Transformation zurück (lowercase + Umlautkonversion + Spaces→_).
function nutzerToUserId(name) {
  const n = String(name || '').trim();
  if (!n) return '';
  const u = loadKnownUsers().find(u => u?.name === n);
  if (u?.id) return u.id;
  return n.toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .replace(/\s+/g, '_');
}
function updateDatalist() {
  document.getElementById('known-persons-list').innerHTML =
    getKnownPersons().map(n => `<option value="${n.replace(/"/g,'&quot;')}">`).join('');
}

function populatePersonsList() {
  const persons = getKnownPersons();
  const container = document.getElementById('add-persons-list');
  container.innerHTML = persons.map(name => {
    const checked = filterPerson === name ? ' checked' : '';
    return `<label class="person-cb"><input type="checkbox" value="${escHtml(name)}"${checked}>${escHtml(name)}</label>`;
  }).join('');
}

// ─── Cloud: Credentials & Helpers ────────────────────────────────────────────
const IS_PROXY = location.hostname === 'localhost' || location.hostname === '127.0.0.1';

function getCloudCreds() {
  try {
    const s = JSON.parse(localStorage.getItem('lgc_cloud') || '{}');
    if (s.user && s.pass && (IS_PROXY || s.url)) return s;
  } catch {}
  if (window.ADMIN_CONFIG?.cloud?.user && window.ADMIN_CONFIG?.cloud?.pass) {
    const c = window.ADMIN_CONFIG.cloud;
    const creds = { url: c.url || '', user: c.user, pass: c.pass };
    localStorage.setItem('lgc_cloud', JSON.stringify(creds));
    return creds;
  }
  return null;
}

function cloudDavBase(creds) {
  if (IS_PROXY) return `/remote.php/dav/files/${encodeURIComponent(creds.user)}/LifeguardClock`;
  const url = creds.url.trim().replace(/\/$/, '')
    .replace(/\/remote\.php\/dav.*/i, '').replace(/\/index\.php.*/i, '');
  return `${url}/remote.php/dav/files/${encodeURIComponent(creds.user)}/LifeguardClock`;
}

function cloudAuth(creds) {
  return 'Basic ' + btoa(unescape(encodeURIComponent(creds.user + ':' + creds.pass)));
}

function syncCloudSaveBtn() {
  const btn = document.getElementById('btn-cloud-save');
  const ind = document.getElementById('hdr-cloud-file');
  if (!cloudFileUrl) {
    btn.disabled = true;
    btn.textContent = '\u2601 Speichern';
    btn.classList.remove('dirty');
    ind.style.display = 'none';
    return;
  }
  const name = cloudFileUrl.split('/').pop();
  ind.textContent = '\u2601 ' + name;
  ind.style.display = '';
  btn.disabled = !cloudDirty;
  if (cloudDirty) {
    btn.textContent = '\u2601 Speichern\u2009*';
    btn.classList.add('dirty');
  } else {
    btn.textContent = '\u2601 Gespeichert';
    btn.classList.remove('dirty');
  }
}

// ─── Cloud: Datei-Liste laden ─────────────────────────────────────────────────
async function openCloudPicker() {
  const creds = getCloudCreds();
  if (!creds) {
    showToast('Keine Cloud-Zugangsdaten gefunden.\nBitte zuerst in admin.html konfigurieren.');
    return;
  }
  const btn = document.getElementById('btn-cloud-load');
  btn.disabled = true; btn.textContent = '\u23F3 Lade\u2026';
  try {
    const base = cloudDavBase(creds);
    const auth = cloudAuth(creds);
    await fetch(base, { method: 'MKCOL', headers: { Authorization: auth } }).catch(() => {});
    const res = await fetch(base, {
      method: 'PROPFIND',
      headers: { Authorization: auth, Depth: '1' },
      cache: 'no-store',
    });
    if (res.status === 404) {
      showToast('Kein LifeguardClock-Ordner in der Cloud.\nBitte erst die Hauptapp synchronisieren.');
      return;
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const xml = await res.text();
    const hrefs = [...xml.matchAll(/<[^>]*:href[^>]*>([^<]+)<\/[^>]*:href>/g)]
      .map(m => decodeURIComponent(m[1].trim()))
      .filter(h => /lgc_pif_.+_\d{4}-\d{2}\.json$/.test(h))
      .sort((a, b) => b.localeCompare(a));
    if (hrefs.length === 0) {
      showToast('Keine PIF-Dateien in der Cloud gefunden.\nBitte erst mit LifeguardClock stempeln um Nutzerdaten zu erzeugen.');
      return;
    }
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
    document.getElementById('modal-cloud').showModal();
  } catch(e) {
    showToast('Cloud-Fehler: ' + e.message);
  } finally {
    btn.disabled = false; btn.textContent = '\u2601 Cloud';
  }
}

// ─── Typen aus Cloud holen und localStorage aktualisieren ─────────────────────
async function refreshTypesFromCloud() {
  const creds = getCloudCreds();
  if (!creds) return;
  try {
    const r = await fetch(`${cloudDavBase(creds)}/lgc_types.json`,
      { headers: { Authorization: cloudAuth(creds) }, cache: 'no-store' });
    if (!r.ok) return;
    const data = await r.json();
    if (!Array.isArray(data.types) || data.types.length === 0) return;
    // lgc_type_config überschreiben damit buildTypeMaps die frischen Farben nimmt
    localStorage.setItem('lgc_cloud_types', JSON.stringify(data.types));
    localStorage.setItem('lgc_type_config', JSON.stringify(
      data.types.filter(t => !t.disabled).map(t => ({ logType: t.logType, label: t.label, color: t.color }))
    ));
  } catch {}
}

// ─── Cloud: Datei laden ───────────────────────────────────────────────────────
async function loadFromCloud(href) {
  const creds = getCloudCreds();
  if (!creds) return;
  const auth    = cloudAuth(creds);
  const fileUrl = IS_PROXY
    ? href
    : (creds.url.trim().replace(/\/$/, '') + (href.startsWith('/') ? href : '/' + href));
  try {
    const [r] = await Promise.all([
      fetch(fileUrl, { headers: { Authorization: auth }, cache: 'no-store' }),
      refreshTypesFromCloud(),
      refreshUsersFromCloud(),
    ]);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const json = await r.json();
    cloudIsPIF = !!(json.version === 1 && json.userId && Array.isArray(json.entries));
    const rawLog = cloudIsPIF ? json.entries : (json.log || []);
    logData    = { ...json, log: normalizeLogEntries(rawLog) };
    cloudFileUrl  = fileUrl;
    cloudDirty    = false;
    // Snapshot der Cloud-Einträge merken für 3-way merge beim nächsten Save
    cloudSnapshot = cloudIsPIF ? logData.log.map(e => ({ ...e })) : null;
    history = []; histIdx = -1; editingId = null; filterPerson = null;
    activeTab = 'table';
    document.querySelectorAll('.tab-btn').forEach(b =>
      b.classList.toggle('active', b.dataset.tab === 'table'));
    buildTypeMaps();
    populateTypSelect();
    pushHistory();
    renderAll();
    syncCloudSaveBtn();
  } catch(e) { showToast('Fehler beim Laden: ' + e.message); }
}

// ─── Cloud: Speichern (PUT) ───────────────────────────────────────────────────
const SAVE_TIMEOUT_MS = 20000;

// 3-way merge: nimmt den frischen Cloud-Stand und applied darauf die Editor-Diffs
// gegen den Snapshot vom Load (Adds, Edits, Deletes). Verhindert, dass Tablet-
// Pushes (Auto-Stops, neue Stempel), die zwischen Load und Save passieren,
// vom blinden PUT \u00FCberschrieben werden.
function mergeWithFreshCloud(freshEntries, localEntries, snapshot) {
  const snapIds  = new Set(snapshot.map(e => String(e.id)));
  const localIds = new Set(localEntries.map(e => String(e.id)));
  const deletedIds = new Set([...snapIds].filter(id => !localIds.has(id)));
  const localById  = new Map(localEntries.map(e => [String(e.id), e]));

  const result = [];
  const seen   = new Set();
  for (const e of freshEntries) {
    const id = String(e.id);
    if (deletedIds.has(id)) continue;          // Editor-L\u00F6schung respektieren
    result.push(localById.get(id) || e);       // Editor-Edit oder Fresh-Version
    seen.add(id);
  }
  for (const e of localEntries) {              // Editor-Hinzuf\u00FCgungen
    if (!seen.has(String(e.id))) result.push(e);
  }
  return result;
}

async function saveToCloud() {
  if (!cloudFileUrl || !cloudDirty) return;
  const creds = getCloudCreds();
  if (!creds) return;

  // Plausibilitäts-Gate: kein Speichern mit strukturell offenen Paaren
  const issues = validatePairs(logData.log);
  if (issues.size > 0) {
    activeTab = 'validation';
    renderAll();
    showToast(`Speichern blockiert: ${issues.size} offene/unvollständige Einträge – bitte erst im Validierungs-Tab beheben.`);
    return;
  }
  // dauer_ms aus aktuellem Struktur-Stand ableiten (Stop − zugehöriger Start)
  logData.log = recomputeDurations(logData.log);
  renderAll();

  const btn = document.getElementById('btn-cloud-save');
  btn.disabled = true; btn.textContent = '\u23F3 Speichere\u2026';
  const ctrl = new AbortController();
  const timeoutId = setTimeout(() => ctrl.abort(), SAVE_TIMEOUT_MS);
  let mergedAdded = 0;
  try {
    let outEntries = logData.log;

    // Nur f\u00FCr PIF-Dateien (concurrent geschrieben von Tablet + Editor): 3-way merge
    if (cloudIsPIF && cloudSnapshot) {
      const freshResp = await fetch(cloudFileUrl, {
        headers: { Authorization: cloudAuth(creds) },
        cache: 'no-store',
        signal: ctrl.signal,
      });
      if (freshResp.ok) {
        const freshData = await freshResp.json();
        const freshEntries = Array.isArray(freshData.entries) ? freshData.entries : [];
        outEntries = mergeWithFreshCloud(freshEntries, logData.log, cloudSnapshot);
        const editorIds = new Set(logData.log.map(e => String(e.id)));
        mergedAdded = outEntries.filter(e => !editorIds.has(String(e.id))).length;
      }
    }

    const out = { ...logData, exported: new Date().toISOString(), count: outEntries.length };
    if (cloudIsPIF) { out.entries = outEntries; delete out.log; }
    else            { out.log     = outEntries; }
    const r = await fetch(cloudFileUrl, {
      method: 'PUT',
      headers: { Authorization: cloudAuth(creds), 'Content-Type': 'application/json' },
      body: JSON.stringify(out, null, 2),
      signal: ctrl.signal,
    });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    cloudDirty = false;
    // Lokalen Stand auf das gemergte Ergebnis aktualisieren, damit nachfolgende
    // Edits gegen den richtigen Snapshot diffen und die UI die Tablet-Adds zeigt
    if (mergedAdded > 0) {
      logData = { ...logData, log: outEntries };
      pushHistory();
      renderAll();
      showToast(`Gespeichert. ${mergedAdded} neue Tablet-Eintr\u00E4ge \u00FCbernommen.`);
    }
    cloudSnapshot = cloudIsPIF ? outEntries.map(e => ({ ...e })) : null;
    syncCloudSaveBtn();
  } catch(e) {
    const msg = e.name === 'AbortError'
      ? `Cloud antwortet nicht (>${SAVE_TIMEOUT_MS/1000}s). Speichern evtl. trotzdem durchgegangen \u2013 nach Reload pr\u00FCfen.`
      : 'Speichern fehlgeschlagen: ' + e.message;
    showToast(msg);
    btn.disabled = false;
    syncCloudSaveBtn();
  } finally {
    clearTimeout(timeoutId);
  }
}

// ─── Monatsbereinigung ────────────────────────────────────────────────────────

// Analysiert eine Menge von PIF-Dateien auf monatsfremde Einträge.
// pifMap: { key → pifData } – key ist href (Cloud) oder Dateiname (Ordner)
// Gibt zurück: { modifiedPifs, newPifs, totalMoved }
//   modifiedPifs: bestehende Dateien mit korrigiertem entries-Array
//   newPifs:      neu zu erstellende Dateien { filename → pifData }
function analyzeCrossMonthEntries(pifMap) {
  const modifiedPifs   = {};
  const pendingByFile  = {};  // { targetFilename → { userId, month, entries[] } }
  let totalMoved       = 0;

  for (const [key, pif] of Object.entries(pifMap)) {
    const fileMonth = pifMonthFromKey(key);
    const userId    = pifUserIdFromKey(key);
    if (!fileMonth || !userId) continue;

    const entries   = pif.entries || [];
    const misplaced = entries.filter(e => monthFromIso(e.zeitstempel) !== fileMonth);
    if (misplaced.length === 0) continue;

    modifiedPifs[key] = { ...pif, entries: entries.filter(e => monthFromIso(e.zeitstempel) === fileMonth) };
    totalMoved += misplaced.length;

    for (const entry of misplaced) {
      const targetMonth    = monthFromIso(entry.zeitstempel);
      const targetFilename = `lgc_pif_${userId}_${targetMonth}.json`;
      if (!pendingByFile[targetFilename])
        pendingByFile[targetFilename] = { userId, month: targetMonth, entries: [] };
      pendingByFile[targetFilename].entries.push(entry);
    }
  }

  const newPifs = {};
  for (const [targetFilename, { userId, month, entries }] of Object.entries(pendingByFile)) {
    // Suche ob Ziel-File bereits in pifMap vorhanden (per Pfad-Ende oder exaktem Namen)
    const existingKey = Object.keys(pifMap).find(
      k => k === targetFilename || k.endsWith('/' + targetFilename)
    );
    if (existingKey) {
      const base = modifiedPifs[existingKey] || { ...pifMap[existingKey] };
      modifiedPifs[existingKey] = { ...base, entries: [...(base.entries || []), ...entries] };
    } else {
      newPifs[targetFilename] = { version: 1, userId, month, entries };
    }
  }

  return { modifiedPifs, newPifs, totalMoved };
}

// Gibt Set der logType-Werte zurück, die autoStartKeys: ['anwesenheit'] haben.
function getServiceTypes() {
  let fullConfig = [];
  try {
    fullConfig = JSON.parse(localStorage.getItem('lgc_cloud_types') || '[]');
    if (!fullConfig.length) fullConfig = JSON.parse(localStorage.getItem('lgc_type_config') || '[]');
  } catch {}
  return new Set(fullConfig.filter(t => t.autoStartKeys?.includes('anwesenheit')).map(t => t.logType));
}

// Prüft ob anwEntries-Array bereits [vonMs, bisMs] abdeckt.
function _anwCovers(vonMs, bisMs, anwEntries) {
  const starts = anwEntries.filter(e => e.aktion === 'start').sort((a, b) => new Date(a.zeitstempel) - new Date(b.zeitstempel));
  const stops  = anwEntries.filter(e => e.aktion === 'stop') .sort((a, b) => new Date(a.zeitstempel) - new Date(b.zeitstempel));
  for (const s of starts) {
    const sMs = new Date(s.zeitstempel).getTime();
    if (sMs > vonMs) break;
    const paired = stops.find(e => new Date(e.zeitstempel).getTime() > sMs);
    if (paired && new Date(paired.zeitstempel).getTime() >= bisMs) return true;
  }
  return false;
}

// Prüft alle Dienst-Paare in effectivePifMap auf Anwesenheits-Abdeckung.
// Gibt { additions: { key → entries[] }, totalAdded } zurück.
function analyzeAnwesenheitCoverage(effectivePifMap) {
  const serviceTypes = getServiceTypes();
  if (serviceTypes.size === 0) return { additions: {}, totalAdded: 0 };

  const additions = {};
  let totalAdded  = 0;

  for (const [key, pif] of Object.entries(effectivePifMap)) {
    const entries = (pif.entries || []).filter(e => !e.deleted);  // Tombstones überspringen
    const userIds = [...new Set(entries.map(e => e.nutzer).filter(Boolean))];

    for (const userId of userIds) {
      const userEntries = entries.filter(e => e.nutzer === userId);
      const anwEntries  = userEntries.filter(e => e.typ === 'anwesenheit');
      const pendingAnw  = [];

      const svcStarts = userEntries
        .filter(e => serviceTypes.has(e.typ) && e.aktion === 'start')
        .sort((a, b) => new Date(a.zeitstempel) - new Date(b.zeitstempel));

      for (const svcStart of svcStarts) {
        const svcStop = userEntries.find(
          e => e.typ === svcStart.typ && e.aktion === 'stop' &&
               new Date(e.zeitstempel) > new Date(svcStart.zeitstempel)
        );
        if (!svcStop) continue;

        const vonMs = new Date(svcStart.zeitstempel).getTime();
        const bisMs = new Date(svcStop.zeitstempel).getTime();

        if (_anwCovers(vonMs, bisMs, [...anwEntries, ...pendingAnw])) continue;

        const anwStart = { id: genId(), nutzer: userId, typ: 'anwesenheit', aktion: 'start', zeitstempel: svcStart.zeitstempel };
        const anwStop  = { id: genId(), nutzer: userId, typ: 'anwesenheit', aktion: 'stop',  zeitstempel: svcStop.zeitstempel, dauer_ms: bisMs - vonMs };

        if (!additions[key]) additions[key] = [];
        additions[key].push(anwStart, anwStop);
        pendingAnw.push(anwStart, anwStop);
        totalAdded += 2;
      }
    }
  }

  return { additions, totalAdded };
}

// Ergänzt fehlende Anwesenheits-Paare in modifiedPifs/newPifs.
// Gibt Anzahl hinzugefügter Einträge zurück (je Paar 2).
function applyAnwesenheitCheck(pifMap, modifiedPifs, newPifs) {
  const effectiveMap = { ...pifMap };
  for (const [k, p] of Object.entries(modifiedPifs)) effectiveMap[k] = p;
  for (const [filename, p] of Object.entries(newPifs)) {
    const existingKey = Object.keys(pifMap).find(k => k === filename || k.endsWith('/' + filename));
    if (existingKey) effectiveMap[existingKey] = p;
    else effectiveMap[filename] = p;
  }

  const { additions, totalAdded } = analyzeAnwesenheitCoverage(effectiveMap);

  for (const [key, addEntries] of Object.entries(additions)) {
    if (modifiedPifs[key]) {
      modifiedPifs[key] = { ...modifiedPifs[key], entries: [...(modifiedPifs[key].entries || []), ...addEntries] };
    } else if (pifMap[key]) {
      modifiedPifs[key] = { ...pifMap[key], entries: [...(pifMap[key].entries || []), ...addEntries] };
    } else if (newPifs[key]) {
      newPifs[key] = { ...newPifs[key], entries: [...(newPifs[key].entries || []), ...addEntries] };
    }
  }

  return totalAdded;
}

// Liefert Einträge, die im cleaned-Array neu als deleted markiert sind (verglichen
// mit orig). Wird gebraucht, weil removeShortPairs/removeOrphanStops Tombstones
// erzeugen statt zu löschen — orig.length und cleaned.length sind dann immer gleich.
function newlyTombstoned(orig, cleaned) {
  const wasDeleted = new Map(orig.map(e => [String(e.id), !!e.deleted]));
  return cleaned.filter(c => c.deleted && !wasDeleted.get(String(c.id)));
}

async function runMonthCleanupCloud() {
  const creds = getCloudCreds();
  if (!creds) { showToast('Keine Cloud-Zugangsdaten gefunden.'); return; }
  document.getElementById('modal-cleanup').close();

  const btn = document.getElementById('cleanup-cloud-btn');
  if (btn) { btn.disabled = true; btn.textContent = '⏳ Prüfe…'; }
  try {
    const base = cloudDavBase(creds);
    const auth = cloudAuth(creds);
    await fetch(base, { method: 'MKCOL', headers: { Authorization: auth } }).catch(() => {});

    const res = await fetch(base, { method: 'PROPFIND', headers: { Authorization: auth, Depth: '1' }, cache: 'no-store' });
    if (!res.ok) throw new Error(`PROPFIND HTTP ${res.status}`);
    const xml = await res.text();
    const pifHrefs = [...xml.matchAll(/<[^>]*:href[^>]*>([^<]+)<\/[^>]*:href>/g)]
      .map(m => decodeURIComponent(m[1].trim()))
      .filter(h => /lgc_pif_.+_\d{4}-\d{2}\.json$/.test(h));

    if (pifHrefs.length === 0) { showToast('Keine PIF-Dateien gefunden.'); return; }

    const pifMap      = {};
    const snapshotMap = {};  // Cloud-Stand beim Load — für 3-way merge beim Write
    const urlByHref   = {};
    await Promise.all(pifHrefs.map(async href => {
      const url = IS_PROXY ? href : creds.url.trim().replace(/\/$/, '') + (href.startsWith('/') ? href : '/' + href);
      urlByHref[href] = url;
      try {
        const r = await fetch(url, { headers: { Authorization: auth }, cache: 'no-store' });
        if (r.ok) {
          pifMap[href]      = await r.json();
          snapshotMap[href] = (pifMap[href].entries || []).map(e => ({ ...e }));
        }
      } catch {}
    }));

    const cleanedByShortPair = {};
    const removedPairLines = [];
    let totalRemoved = 0;
    for (const [key, pif] of Object.entries(pifMap)) {
      const orig    = pif.entries || [];
      const cleaned = removeShortPairs(orig, MIN_PAIR_DURATION_MS);
      // removeShortPairs tombstoned statt zu löschen — die Längen sind gleich.
      // Detektiere stattdessen neu-tombstonete Einträge.
      const tombstoned = newlyTombstoned(orig, cleaned);
      if (tombstoned.length > 0) {
        totalRemoved += tombstoned.length;
        const starts = tombstoned.filter(e => e.aktion === 'start');
        const stops  = tombstoned.filter(e => e.aktion === 'stop');
        for (const s of starts) {
          const t = stops.find(e => e.nutzer === s.nutzer && e.typ === s.typ);
          if (!t) continue;
          const durMin = Math.round((new Date(t.zeitstempel) - new Date(s.zeitstempel)) / 60000);
          const date = new Date(s.zeitstempel).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
          const tS = new Date(s.zeitstempel).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
          const tE = new Date(t.zeitstempel).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
          removedPairLines.push(`${s.nutzer}  ·  ${s.typ}  ·  ${date} ${tS}–${tE} (${durMin} min)`);
        }
        cleanedByShortPair[key] = { ...pif, entries: cleaned };
        pifMap[key] = cleanedByShortPair[key];
      }
    }

    const { modifiedPifs, newPifs, totalMoved } = analyzeCrossMonthEntries(pifMap);
    for (const [key, pif] of Object.entries(cleanedByShortPair)) {
      if (!modifiedPifs[key]) modifiedPifs[key] = pif;
    }
    const totalAdded = applyAnwesenheitCheck(pifMap, modifiedPifs, newPifs);
    if (totalMoved === 0 && totalAdded === 0 && totalRemoved === 0) { showToast('Alle Einträge sind im richtigen Monats-File ✓'); return; }

    if (totalRemoved > 0) {
      const list = removedPairLines.map(l => `• ${l}`).join('\n');
      if (!confirm(
        `${totalRemoved} Kurzstempel-Paar${totalRemoved !== 1 ? 'e' : ''} (unter 15 Minuten) werden als gelöscht markiert (Tombstone, im PIF erhalten):\n\n${list}\n\nFortfahren?`
      )) return;
    }

    const hdrs = { Authorization: auth, 'Content-Type': 'application/json' };
    // 3-way merge pro modifiziertem PIF: erst frischen Stand holen, lokale Diffs
    // gegen Snapshot applizieren, dann PUT. Tablet-Pushes seit dem Bulk-Load überleben.
    await Promise.all([
      ...Object.entries(modifiedPifs).map(async ([href, pif]) => {
        const url = urlByHref[href] || (IS_PROXY ? href : creds.url.trim().replace(/\/$/, '') + (href.startsWith('/') ? href : '/' + href));
        let outEntries = pif.entries || [];
        const snapshot = snapshotMap[href];
        if (snapshot) {
          try {
            const freshResp = await fetch(url, { headers: { Authorization: auth }, cache: 'no-store' });
            if (freshResp.ok) {
              const freshData = await freshResp.json();
              const freshEntries = Array.isArray(freshData.entries) ? freshData.entries : [];
              outEntries = mergeWithFreshCloud(freshEntries, outEntries, snapshot);
            }
          } catch {}
        }
        const merged = { ...pif, entries: outEntries };
        const r = await fetch(url, { method: 'PUT', headers: hdrs, body: JSON.stringify(buildPifOutput(merged), null, 2) });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
      }),
      ...Object.entries(newPifs).map(([filename, pif]) =>
        fetch(`${base}/${filename}`, { method: 'PUT', headers: hdrs, body: JSON.stringify(buildPifOutput(pif), null, 2) })
          .then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); })
      ),
    ]);

    const parts = [];
    if (totalRemoved) parts.push(`${totalRemoved} Kurzstempel-Eintrag${totalRemoved !== 1 ? 'e' : ''} entfernt`);
    if (totalMoved) parts.push(`${totalMoved} Eintrag${totalMoved !== 1 ? 'e' : ''} verschoben`);
    if (totalAdded) parts.push(`${totalAdded / 2} Anwesenheits-Block${totalAdded / 2 !== 1 ? 'e' : ''} ergänzt`);
    showToast(parts.join(', ') + ' ✓');
  } catch (e) {
    showToast('Fehler: ' + e.message);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = '☁ Cloud'; }
  }
}

async function runMonthCleanupDirectory() {
  if (!window.showDirectoryPicker) {
    showToast('Ordner-Picker wird in diesem Browser nicht unterstützt (Chrome/Edge benötigt).');
    return;
  }
  document.getElementById('modal-cleanup').close();

  let dirHandle;
  try {
    dirHandle = await window.showDirectoryPicker({ mode: 'readwrite' });
  } catch (e) {
    if (e.name !== 'AbortError') showToast('Ordner-Zugriff fehlgeschlagen: ' + e.message);
    return;
  }

  const btn = document.getElementById('cleanup-dir-btn');
  if (btn) { btn.disabled = true; btn.textContent = '⏳ Prüfe…'; }
  try {
    const pifMap    = {};
    const handleMap = {};
    for await (const [name, handle] of dirHandle.entries()) {
      if (handle.kind !== 'file' || !/^lgc_pif_.+_\d{4}-\d{2}\.json$/.test(name)) continue;
      try {
        const file = await handle.getFile();
        pifMap[name] = JSON.parse(await file.text());
        handleMap[name] = handle;
      } catch {}
    }

    if (Object.keys(pifMap).length === 0) { showToast('Keine PIF-Dateien im Ordner gefunden.'); return; }

    const cleanedByShortPair = {};
    const removedPairLines = [];
    let totalRemoved = 0;
    for (const [key, pif] of Object.entries(pifMap)) {
      const orig    = pif.entries || [];
      const cleaned = removeShortPairs(orig, MIN_PAIR_DURATION_MS);
      const tombstoned = newlyTombstoned(orig, cleaned);
      if (tombstoned.length > 0) {
        totalRemoved += tombstoned.length;
        const starts = tombstoned.filter(e => e.aktion === 'start');
        const stops  = tombstoned.filter(e => e.aktion === 'stop');
        for (const s of starts) {
          const t = stops.find(e => e.nutzer === s.nutzer && e.typ === s.typ);
          if (!t) continue;
          const durMin = Math.round((new Date(t.zeitstempel) - new Date(s.zeitstempel)) / 60000);
          const date = new Date(s.zeitstempel).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
          const tS = new Date(s.zeitstempel).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
          const tE = new Date(t.zeitstempel).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
          removedPairLines.push(`${s.nutzer}  ·  ${s.typ}  ·  ${date} ${tS}–${tE} (${durMin} min)`);
        }
        cleanedByShortPair[key] = { ...pif, entries: cleaned };
        pifMap[key] = cleanedByShortPair[key];
      }
    }

    const { modifiedPifs, newPifs, totalMoved } = analyzeCrossMonthEntries(pifMap);
    for (const [key, pif] of Object.entries(cleanedByShortPair)) {
      if (!modifiedPifs[key]) modifiedPifs[key] = pif;
    }
    const totalAdded = applyAnwesenheitCheck(pifMap, modifiedPifs, newPifs);
    if (totalMoved === 0 && totalAdded === 0 && totalRemoved === 0) { showToast('Alle Einträge sind im richtigen Monats-File ✓'); return; }

    if (totalRemoved > 0) {
      const list = removedPairLines.map(l => `• ${l}`).join('\n');
      if (!confirm(
        `${totalRemoved} Kurzstempel-Paar${totalRemoved !== 1 ? 'e' : ''} (unter 15 Minuten) werden als gelöscht markiert (Tombstone, im PIF erhalten):\n\n${list}\n\nFortfahren?`
      )) return;
    }

    for (const [filename, pif] of Object.entries(modifiedPifs)) {
      const handle = handleMap[filename];
      if (!handle) continue;
      const writable = await handle.createWritable();
      await writable.write(JSON.stringify(buildPifOutput(pif), null, 2));
      await writable.close();
    }
    for (const [filename, pif] of Object.entries(newPifs)) {
      const handle   = await dirHandle.getFileHandle(filename, { create: true });
      const writable = await handle.createWritable();
      await writable.write(JSON.stringify(buildPifOutput(pif), null, 2));
      await writable.close();
    }

    const parts = [];
    if (totalRemoved) parts.push(`${totalRemoved} Kurzstempel-Eintrag${totalRemoved !== 1 ? 'e' : ''} entfernt`);
    if (totalMoved) parts.push(`${totalMoved} Eintrag${totalMoved !== 1 ? 'e' : ''} verschoben`);
    if (totalAdded) parts.push(`${totalAdded / 2} Anwesenheits-Block${totalAdded / 2 !== 1 ? 'e' : ''} ergänzt`);
    showToast(parts.join(', ') + ' ✓');
  } catch (e) {
    showToast('Fehler: ' + e.message);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = '📂 Ordner'; }
  }
}

// ─── Datei laden / neu ────────────────────────────────────────────────────────
async function loadFile(file) {
  try {
    const json = JSON.parse(await file.text());
    const isPIF = !!(json.version === 1 && json.userId && Array.isArray(json.entries));
    const rawLog = isPIF ? json.entries : (json.log || []);
    logData      = { ...json, log: normalizeLogEntries(rawLog) };
    cloudFileUrl = null; cloudDirty = false; cloudIsPIF = isPIF; cloudSnapshot = null;
    history = []; histIdx = -1; editingId = null; filterPerson = null;
    activeTab = 'table';
    document.querySelectorAll('.tab-btn').forEach(b =>
      b.classList.toggle('active', b.dataset.tab === 'table'));
    buildTypeMaps();
    populateTypSelect();
    pushHistory();
    renderAll();
    syncCloudSaveBtn();
  } catch(e) { showToast('Ungültige JSON-Datei: ' + e.message); }
}

function newFile() {
  const today = new Date().toISOString().slice(0,10);
  logData = { version: 2, exported: new Date().toISOString(),
              logicalDay: today, count: 0, log: [] };
  cloudFileUrl = null; cloudDirty = false; cloudIsPIF = false; cloudSnapshot = null;
  history = []; histIdx = -1; editingId = null; filterPerson = null;
  activeTab = 'table';
  document.querySelectorAll('.tab-btn').forEach(b =>
    b.classList.toggle('active', b.dataset.tab === 'table'));
  buildTypeMaps();
  populateTypSelect();
  pushHistory();
  renderAll();
  syncCloudSaveBtn();
}

// ─── Undo / Redo ──────────────────────────────────────────────────────────────
function pushHistory() {
  history = history.slice(0, histIdx + 1);
  history.push(JSON.stringify({ log: logData.log, logicalDay: logData.logicalDay }));
  if (history.length > 50) history.shift();
  histIdx = history.length - 1;
  syncUndoButtons();
}
function _restoreSnap(snap) {
  logData.log        = snap.log;
  logData.logicalDay = snap.logicalDay;
  logData.count      = snap.log.length;
  document.getElementById('inp-logical-day').value = snap.logicalDay || '';
  editingId = null;
  markDirty();
  syncUndoButtons();
  renderAll();
}
function undo() {
  if (histIdx <= 0) return;
  histIdx--;
  _restoreSnap(JSON.parse(history[histIdx]));
}
function redo() {
  if (histIdx >= history.length - 1) return;
  histIdx++;
  _restoreSnap(JSON.parse(history[histIdx]));
}
function syncUndoButtons() {
  document.getElementById('btn-undo').disabled = histIdx <= 0;
  document.getElementById('btn-redo').disabled = histIdx >= history.length - 1;
}

// ─── Paar-Validierung ─────────────────────────────────────────────────────────
function validatePairs(log) {
  const issues = new Set();
  // Heute noch laufende Stempelungen (aktueller logischer Tag, Tagesgrenze CONFIG.dayBoundaryHour)
  // sind legitim offen — die Person ist noch im Dienst. Sie dürfen weder als Issue gezählt werden
  // noch das Speichern blockieren. Offene Positionen von Vortagen (vergessenes Ausstempeln) bleiben Fehler.
  const DAY_BOUNDARY = (typeof CONFIG !== 'undefined' && CONFIG?.dayBoundaryHour) ?? 4;
  const logicalDay = (isoTs) => {
    const d = new Date(isoTs);
    if (d.getHours() < DAY_BOUNDARY) d.setDate(d.getDate() - 1);
    return d.toISOString().slice(0, 10);
  };
  const todayLogical = logicalDay(new Date().toISOString());
  const groups = {};
  for (const e of log) {
    if (e.deleted) continue;  // Tombstones nicht mitwerten — sonst False-Positives auf Live-Pairs
    const k = `${e.nutzer}|${e.typ}`;
    if (!groups[k]) groups[k] = [];
    groups[k].push(e);
  }
  for (const entries of Object.values(groups)) {
    const sorted = [...entries].sort((a,b) => new Date(a.zeitstempel) - new Date(b.zeitstempel));
    let openStart = null;
    for (const e of sorted) {
      if (e.aktion === 'start') {
        if (openStart) issues.add(openStart.id); // doppelter Start
        openStart = e;
      } else {
        if (!openStart) issues.add(e.id); // Stop ohne Start
        else openStart = null;
      }
    }
    // unclosed: nur werten, wenn nicht am aktuellen logischen Tag (heute legitim noch offen)
    if (openStart && logicalDay(openStart.zeitstempel) !== todayLogical) issues.add(openStart.id);
  }
  return issues;
}
function recomputeDurations(log) {
  const groups = {};
  for (const e of log) {
    if (e.deleted) continue;
    const k = `${e.nutzer}|${e.typ}`;
    (groups[k] = groups[k] || []).push(e);
  }
  const newDur = new Map();   // Original-Eintrag → neue dauer_ms
  for (const entries of Object.values(groups)) {
    const sorted = [...entries].sort((a, b) => new Date(a.zeitstempel) - new Date(b.zeitstempel));
    let openStart = null;
    for (const e of sorted) {
      if (e.aktion === 'start') {
        openStart = e;
      } else if (openStart) {
        newDur.set(e, new Date(e.zeitstempel).getTime() - new Date(openStart.zeitstempel).getTime());
        openStart = null;
      }
    }
  }
  return log.map(e => newDur.has(e) ? { ...e, dauer_ms: newDur.get(e) } : e);
}

// ─── Kurzstempel-Cleanup-Helpers ─────────────────────────────────────────────
const MIN_PAIR_DURATION_MS = 15 * 60 * 1000; // Dienste unter 15 min gelten nicht als gültige Stempelung


function removeShortPairs(entries, maxMs) {
  const idsToRemove = new Set();
  const groups = {};
  for (const e of entries) {
    if (e.deleted) continue;  // Tombstones bei der Analyse ignorieren
    const k = `${e.nutzer}|||${e.typ}`;
    (groups[k] = groups[k] || []).push(e);
  }
  for (const group of Object.values(groups)) {
    const sorted = group.slice().sort((a, b) => new Date(a.zeitstempel) - new Date(b.zeitstempel));
    let openStart = null;
    for (const e of sorted) {
      if (e.aktion === 'start') {
        openStart = e;
      } else if (openStart) {
        const dur = new Date(e.zeitstempel) - new Date(openStart.zeitstempel);
        if (dur >= 0 && dur < maxMs) {
          idsToRemove.add(String(openStart.id));
          idsToRemove.add(String(e.id));
        }
        openStart = null;
      }
    }
  }
  if (!idsToRemove.size) return entries;
  // Soft-delete statt physisch entfernen (Tombstones)
  const now = new Date().toISOString();
  return entries.map(e =>
    idsToRemove.has(String(e.id)) ? { ...e, deleted: true, deletedAt: now } : e
  );
}

function removeOrphanStops(entries) {
  const idsToRemove = new Set();
  const groups = {};
  for (const e of entries) {
    if (e.deleted) continue;  // Tombstones bei der Analyse ignorieren
    const k = `${e.nutzer}|||${e.typ}`;
    (groups[k] = groups[k] || []).push(e);
  }
  for (const group of Object.values(groups)) {
    const sorted = group.slice().sort((a, b) => new Date(a.zeitstempel) - new Date(b.zeitstempel));
    let openStart = null;
    for (const e of sorted) {
      if (e.aktion === 'start') {
        openStart = e;
      } else {
        if (!openStart) idsToRemove.add(String(e.id));
        else openStart = null;
      }
    }
  }
  if (!idsToRemove.size) return entries;
  // Soft-delete statt physisch entfernen
  const now = new Date().toISOString();
  return entries.map(e =>
    idsToRemove.has(String(e.id)) ? { ...e, deleted: true, deletedAt: now } : e
  );
}

// ─── Auto-Stop-Reasons (Spiegel von AUTO_REASONS aus lifeguardclock.js) ─────
// Diese Reasons werden im Editor als "Auto-Stop prüfen"-Issue gezeigt.
// adminUserStop / adminStopAll sind bewusste Admin-Aktionen → kein Review-Issue.
const AUTO_STOP_REVIEW_REASONS = new Set(['maxDuration', 'zeitfensterEnd', 'dayBoundary', 'shutdown']);
const AUTO_REASON_LABELS = {
  maxDuration:    'Max-Dauer erreicht',
  zeitfensterEnd: 'Zeitfenster abgelaufen',
  dayBoundary:    'Tageswechsel',
  shutdown:       'Gerät heruntergefahren',
  adminUserStop:  'Per Admin ausgestempelt',
  adminStopAll:   'Admin: Alle ausstempeln',
};
function autoReasonLabel(reason) {
  if (reason === 'dayBoundary') {
    const h = (typeof CONFIG !== 'undefined' && CONFIG?.dayBoundaryHour) ?? 4;
    return `Tageswechsel (${String(h).padStart(2, '0')}:00)`;
  }
  return AUTO_REASON_LABELS[reason] || 'Automatisch erzeugter Stop';
}

// ─── buildValidationIssues ───────────────────────────────────────────────────
function buildValidationIssues(enrichedEntries, typesConfig) {
  const DAY_BOUNDARY = (typeof CONFIG !== 'undefined' && CONFIG?.dayBoundaryHour) ?? 4;
  function logicalDay(isoTs) {
    const d = new Date(isoTs);
    if (d.getHours() < DAY_BOUNDARY) d.setDate(d.getDate() - 1);
    return d.toISOString().slice(0, 10);
  }
  // Heute noch laufende Stempelungen sind legitim offen — kein open-start-Issue dafür.
  const todayLogical = logicalDay(new Date().toISOString());
  const groups = {};
  for (const e of enrichedEntries) {
    const k = `${e.nutzer}|||${e.typ}`;
    if (!groups[k]) groups[k] = [];
    groups[k].push(e);
  }
  const issues = [];
  for (const group of Object.values(groups)) {
    const sorted = [...group].sort((a, b) => new Date(a.zeitstempel) - new Date(b.zeitstempel));
    let openStart = null;
    for (const e of sorted) {
      if (e.aktion === 'start') {
        if (openStart) {
          issues.push({ issueType: 'double-start', person: e.nutzer, logType: e.typ,
            logicalDate: logicalDay(openStart.zeitstempel), mainEntry: null,
            entries: [openStart, e], pifHref: openStart.pifHref, linked: [], skipped: false });
        }
        openStart = e;
      } else {
        if (!openStart) {
          issues.push({ issueType: 'orphan-stop', person: e.nutzer, logType: e.typ,
            logicalDate: logicalDay(e.zeitstempel), mainEntry: e,
            entries: [e], pifHref: e.pifHref, linked: [], skipped: false });
        } else {
          const durMs = new Date(e.zeitstempel) - new Date(openStart.zeitstempel);
          if (durMs > 0 && durMs < MIN_PAIR_DURATION_MS) {
            issues.push({ issueType: 'short-pair', person: e.nutzer, logType: e.typ,
              logicalDate: logicalDay(openStart.zeitstempel), mainEntry: null,
              entries: [openStart, e], pifHref: openStart.pifHref, linked: [], skipped: false });
          }
          // Auto-Stop-Review: stop ist auto + reviewbarer reason + noch nicht confirmed
          // mainEntry führt openStart mit, damit Anpassen die Dauer auf Basis des Starts neu berechnen kann.
          if (e.auto && !e.confirmed && AUTO_STOP_REVIEW_REASONS.has(e.autoReason)) {
            issues.push({ issueType: 'auto-stop-review', person: e.nutzer, logType: e.typ,
              logicalDate: logicalDay(e.zeitstempel), mainEntry: e, startEntry: openStart,
              autoReason: e.autoReason,
              entries: [e], pifHref: e.pifHref, linked: [], skipped: false });
          }
          openStart = null;
        }
      }
    }
    if (openStart && logicalDay(openStart.zeitstempel) !== todayLogical) {
      issues.push({ issueType: 'open-start', person: openStart.nutzer, logType: openStart.typ,
        logicalDate: logicalDay(openStart.zeitstempel), mainEntry: openStart,
        entries: [openStart], pifHref: openStart.pifHref, linked: [], skipped: false });
    }
  }
  return issues;
}

// ─── getLinkedIssues ─────────────────────────────────────────────────────────
function getLinkedIssues(issue, allIssues, typesConfig) {
  if (issue.issueType !== 'open-start') return [];
  const myType = typesConfig.find(t => t.logType === issue.logType);
  const myIsService = !!myType?.autoStartKeys?.includes('anwesenheit');
  return allIssues.filter(o =>
    o !== issue &&
    o.issueType === 'open-start' &&
    o.person === issue.person &&
    o.logicalDate === issue.logicalDate &&
    !o.skipped &&
    (
      (issue.logType === 'anwesenheit' &&
        !!typesConfig.find(t => t.logType === o.logType)?.autoStartKeys?.includes('anwesenheit')) ||
      (myIsService && o.logType === 'anwesenheit')
    )
  );
}

// ─── Validation State ─────────────────────────────────────────────────────────
let validationIssues   = [];
let validationPifCache = {};
let validationPifSnapshot = {};  // Kopie der Cloud-Einträge beim Load — für 3-way merge in savePifHrefs
let _validationSaving  = false;

// ─── Fix-Mutationsfunktionen ──────────────────────────────────────────────────
function applyOpenStartFix(issue, stopIso, linkedToFix) {
  const dur = new Date(stopIso) - new Date(issue.mainEntry.zeitstempel);
  validationPifCache[issue.pifHref].entries.push({
    id: genId(), nutzer: issue.person, typ: issue.logType,
    aktion: 'stop', zeitstempel: stopIso, dauer_ms: dur,
  });
  for (const linked of linkedToFix) {
    const linkedDur = new Date(stopIso) - new Date(linked.mainEntry.zeitstempel);
    validationPifCache[linked.pifHref].entries.push({
      id: genId(), nutzer: linked.person, typ: linked.logType,
      aktion: 'stop', zeitstempel: stopIso, dauer_ms: linkedDur,
    });
  }
}

function applyOrphanStopFix(issue, startIso) {
  validationPifCache[issue.pifHref].entries.push({
    id: genId(), nutzer: issue.person, typ: issue.logType,
    aktion: 'start', zeitstempel: startIso,
  });
  const stopInCache = validationPifCache[issue.pifHref].entries.find(
    e => String(e.id) === String(issue.mainEntry.id)
  );
  if (stopInCache) stopInCache.dauer_ms = new Date(stopInCache.zeitstempel) - new Date(startIso);
}

function applyDoubleStartFix(issue, deleteId) {
  const toDelete = issue.entries.find(e => String(e.id) === String(deleteId));
  if (!toDelete || !validationPifCache[toDelete.pifHref]) return;
  const now = new Date().toISOString();
  validationPifCache[toDelete.pifHref].entries =
    validationPifCache[toDelete.pifHref].entries.map(e =>
      String(e.id) === String(deleteId) ? { ...e, deleted: true, deletedAt: now } : e
    );
}

function applyShortPairFix(issue, newStartIso, newStopIso) {
  const [start, stop] = issue.entries;
  const startInCache = validationPifCache[start.pifHref].entries.find(
    e => String(e.id) === String(start.id)
  );
  const stopInCache = validationPifCache[stop.pifHref].entries.find(
    e => String(e.id) === String(stop.id)
  );
  if (startInCache) startInCache.zeitstempel = newStartIso;
  if (stopInCache) {
    stopInCache.zeitstempel = newStopIso;
    stopInCache.dauer_ms = new Date(newStopIso) - new Date(newStartIso);
  }
}

function applyDeleteFix(issue) {
  const now = new Date().toISOString();
  const toDeleteIds = new Set(issue.entries.map(e => String(e.id)));
  for (const e of issue.entries) {
    validationPifCache[e.pifHref].entries =
      validationPifCache[e.pifHref].entries.map(c =>
        toDeleteIds.has(String(c.id)) ? { ...c, deleted: true, deletedAt: now } : c
      );
  }
}

// Auto-Stop bestätigen: setzt confirmed:true. Auto-Flag/Reason bleiben als Historie.
function applyAutoStopConfirmFix(issue) {
  const now = new Date().toISOString();
  validationPifCache[issue.pifHref].entries =
    validationPifCache[issue.pifHref].entries.map(c =>
      String(c.id) === String(issue.mainEntry.id)
        ? { ...c, confirmed: true, confirmedAt: now }
        : c
    );
}

// Auto-Stop anpassen: neue Stop-Zeit, dauer_ms neu aus Start-Eintrag (oder dem schon
// vorhandenen dauer_ms relativ). confirmed:true + editedAt für Audit-Trail.
function applyAutoStopAdjustFix(issue, newStopIso) {
  const now = new Date().toISOString();
  const startTs = issue.startEntry ? new Date(issue.startEntry.zeitstempel).getTime() : null;
  const newStopMs = new Date(newStopIso).getTime();
  const newDur = (startTs !== null) ? Math.max(0, newStopMs - startTs) : (issue.mainEntry.dauer_ms || 0);
  validationPifCache[issue.pifHref].entries =
    validationPifCache[issue.pifHref].entries.map(c =>
      String(c.id) === String(issue.mainEntry.id)
        ? { ...c, zeitstempel: newStopIso, dauer_ms: newDur, confirmed: true, editedAt: now }
        : c
    );
}

// Auto-Stop verschieben in einen anderen Monats-PIF (z. B. wenn die Korrektur
// einen anderen logischen Monat trifft). Insert-then-Tombstone-Reihenfolge:
// 1) neuer Eintrag (neue ID) in Ziel-PIF — fail-fast, kein Datenverlust wenn Ziel down.
// 2) Original-Eintrag in Quell-PIF als Tombstone markieren + speichern.
async function applyAutoStopAdjustFixCrossMonth(issue, newStopIso, newMonth) {
  const creds = getCloudCreds();
  if (!creds) throw new Error('Keine Cloud-Zugangsdaten');
  const userId = pifUserIdFromKey(issue.pifHref);
  if (!userId) throw new Error('UserId aus PIF-Pfad nicht ermittelbar');

  const now = new Date().toISOString();
  const startTs = issue.startEntry ? new Date(issue.startEntry.zeitstempel).getTime() : null;
  const newStopMs = new Date(newStopIso).getTime();
  const newDur = (startTs !== null) ? Math.max(0, newStopMs - startTs) : (issue.mainEntry.dauer_ms || 0);

  // Neuer Eintrag mit NEUER ID — keine ID-Kollision mit dem Tombstone in der Quell-PIF.
  // auto/autoReason bleiben als Historie erhalten; confirmed+editedAt markieren die Bearbeitung.
  const newEntry = {
    id: genId(),
    nutzer: issue.mainEntry.nutzer,
    typ:    issue.mainEntry.typ,
    aktion: 'stop',
    zeitstempel: newStopIso,
    dauer_ms: newDur,
    auto: !!issue.mainEntry.auto,
    autoReason: issue.mainEntry.autoReason,
    confirmed: true,
    editedAt: now,
    movedFromId: String(issue.mainEntry.id),  // Audit-Trail
  };
  // 1) Insert in Ziel-PIF (eigene 3-way-merge-Logik in _saveEntriesToCloudPif)
  await _saveEntriesToCloudPif(userId, newMonth, [newEntry], creds);

  // 2) Tombstone in Quell-PIF setzen und speichern.
  validationPifCache[issue.pifHref].entries =
    validationPifCache[issue.pifHref].entries.map(c =>
      String(c.id) === String(issue.mainEntry.id)
        ? { ...c, deleted: true, deletedAt: now, movedToMonth: newMonth }
        : c
    );
  await savePifHrefs([issue.pifHref]);
}

// ─── Cloud: PIF-Dateien speichern ─────────────────────────────────────────────
async function savePifHrefs(hrefs) {
  const creds = getCloudCreds();
  if (!creds) throw new Error('Keine Cloud-Zugangsdaten');
  const auth = cloudAuth(creds);
  await Promise.all([...new Set(hrefs)].map(async href => {
    const pif      = validationPifCache[href];
    const snapshot = validationPifSnapshot[href] || pif.entries.map(e => ({ ...e }));
    let outEntries = pif.entries;
    // 3-way merge: erst frischen Cloud-Stand holen, dann lokale Diffs gegen Snapshot
    // applizieren. Tablet-Pushes, die seit fetchAndValidate passiert sind, überleben.
    try {
      const freshResp = await fetch(href, { headers: { Authorization: auth }, cache: 'no-store' });
      if (freshResp.ok) {
        const freshData = await freshResp.json();
        const freshEntries = Array.isArray(freshData.entries) ? freshData.entries : [];
        outEntries = mergeWithFreshCloud(freshEntries, pif.entries, snapshot);
      }
    } catch {}
    const out = { ...pif, entries: outEntries, exported: new Date().toISOString(), count: outEntries.length };
    const r = await fetch(href, {
      method: 'PUT',
      headers: { Authorization: auth, 'Content-Type': 'application/json' },
      body: JSON.stringify(out, null, 2),
    });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    // Snapshot + Cache auf gemergten Stand aktualisieren
    validationPifCache[href].entries = outEntries;
    validationPifSnapshot[href] = outEntries.map(e => ({ ...e }));
  }));
}

function issueTypeLabel(type) {
  return { 'open-start': 'Vergessen auszustempeln', 'orphan-stop': 'Stop ohne Start',
           'double-start': 'Doppelt eingestempelt', 'short-pair': 'Verdächtig kurze Dauer',
           'auto-stop-review': 'Auto-Stop prüfen',
         }[type] || type;
}

function setValidationTabBadge(state) {
  const tab = document.getElementById('tab-validation');
  if (!tab) return;
  tab.style.display = '';
  if (state === 'loading') { tab.textContent = '⏳ Prüfe…'; return; }
  if (state === 'error')   { tab.textContent = '⚠ Fehler'; return; }
  const n = typeof state === 'number' ? state : validationIssues.filter(i => !i.skipped).length;
  tab.textContent = n === 0 ? '✓ Alles OK' : `⚠ Probleme (${n})`;
}

async function fetchAndValidate() {
  const creds = getCloudCreds();
  if (!creds) {
    showToast('Keine Cloud-Zugangsdaten gefunden.\nBitte zuerst in admin.html konfigurieren.');
    return;
  }
  const btn = document.getElementById('btn-validate-all');
  btn.disabled = true;
  setValidationTabBadge('loading');
  // Tab anzeigen + aktivieren
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  document.getElementById('tab-validation').classList.add('active');
  activeTab = 'validation';
  document.getElementById('panel-table').hidden    = true;
  document.getElementById('panel-timeline').hidden = true;
  document.getElementById('panel-validation').hidden = false;
  document.getElementById('panel-empty').hidden    = true;
  document.getElementById('validation-cards').innerHTML =
    '<div class="v-empty"><div class="v-empty-title" style="color:var(--text-2)">Lade PIF-Dateien…</div></div>';
  try {
    const base = cloudDavBase(creds);
    const auth = cloudAuth(creds);
    await Promise.all([
      fetch(base, { method: 'MKCOL', headers: { Authorization: auth } }).catch(() => {}),
      refreshTypesFromCloud(),
      refreshUsersFromCloud(),
    ]);
    const res = await fetch(base, { method: 'PROPFIND',
      headers: { Authorization: auth, Depth: '1' }, cache: 'no-store' });
    if (!res.ok) throw new Error(`PROPFIND HTTP ${res.status}`);
    const xml = await res.text();

    const now = new Date();
    const months = [
      `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`,
      (() => { const d = new Date(now); d.setMonth(d.getMonth() - 1);
               return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; })(),
    ];

    const hrefs = [...xml.matchAll(/<[^>]*:href[^>]*>([^<]+)<\/[^>]*:href>/g)]
      .map(m => decodeURIComponent(m[1].trim()))
      .filter(h => /lgc_pif_.+_\d{4}-\d{2}\.json$/.test(h) &&
                   months.some(mo => h.includes(`_${mo}.json`)));

    if (hrefs.length === 0) {
      setValidationTabBadge(0);
      document.getElementById('validation-cards').innerHTML =
        '<div class="v-empty"><div class="v-empty-icon">☁</div>' +
        '<div class="v-empty-title" style="color:var(--text-2)">Keine PIF-Dateien für die letzten zwei Monate gefunden</div></div>';
      return;
    }

    validationPifCache = {};
    validationPifSnapshot = {};
    const results = await Promise.allSettled(hrefs.map(async href => {
      const fileUrl = IS_PROXY
        ? href
        : (creds.url.trim().replace(/\/$/, '') + (href.startsWith('/') ? href : '/' + href));
      const r = await fetch(fileUrl, { headers: { Authorization: auth }, cache: 'no-store' });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const data = await r.json();
      // Auto-Einträge mitnehmen: Auto-Stops sind echte Zeitpunkte und schließen
      // legitimer Weise Sessions ab (Zeitfenster-Ende, mutex). Filterte man sie weg,
      // entstünden False-Positive open-start- und double-start-Issues.
      const normalized = normalizeLogEntries(data.entries || []);
      validationPifCache[fileUrl]    = { ...data, entries: normalized };
      validationPifSnapshot[fileUrl] = normalized.map(e => ({ ...e }));
      return fileUrl;
    }));

    const failed = results.filter(r => r.status === 'rejected').length;
    if (failed > 0) showToast(`${failed} Datei(en) konnten nicht geladen werden.`);

    const enrichedEntries = [];
    for (const [href, pif] of Object.entries(validationPifCache)) {
      for (const e of pif.entries) {
        if (e.deleted) continue;  // Tombstones überspringen — keine False-Positive-Issues
        enrichedEntries.push({ ...e, pifHref: href });
      }
    }

    let typesConfig = [];
    try {
      typesConfig = JSON.parse(localStorage.getItem('lgc_cloud_types') || '[]');
      if (!typesConfig.length) typesConfig = JSON.parse(localStorage.getItem('lgc_type_config') || '[]');
    } catch {}

    validationIssues = buildValidationIssues(enrichedEntries, typesConfig);
    for (const issue of validationIssues) {
      issue.linked = getLinkedIssues(issue, validationIssues, typesConfig);
    }

    buildTypeMaps();
    renderValidationPanel();
  } catch (e) {
    showToast('Fehler beim Prüfen: ' + e.message);
    setValidationTabBadge('error');
  } finally {
    btn.disabled = false;
  }
}

function renderValidationPanel() {
  const active = validationIssues.filter(i => !i.skipped);
  setValidationTabBadge(active.length);
  const container = document.getElementById('validation-cards');
  if (!container) return;

  if (validationIssues.length === 0) {
    container.innerHTML = '<div class="v-empty"><div class="v-empty-icon">✓</div>' +
      '<div class="v-empty-title">Keine Probleme gefunden</div></div>';
    return;
  }

  let html = '';
  if (active.length === 0 && validationIssues.some(i => i.skipped)) {
    html += `<div class="v-all-skipped">${validationIssues.length} Issue(s) übersprungen.&nbsp;` +
      `<button class="btn btn-sm" id="btn-reset-skip">Alle zurücksetzen</button></div>`;
  }
  for (let i = 0; i < validationIssues.length; i++) {
    html += renderIssueCard(validationIssues[i], i);
  }
  container.innerHTML = html;
}

function renderIssueCard(issue, idx) {
  const ti = _TYPE_MAP[issue.logType] ||
    { label: issue.logType, main: '#9ca3af', dim: 'rgba(156,163,175,.15)' };
  const dateStr = issue.logicalDate
    ? new Date(issue.logicalDate + 'T12:00:00').toLocaleDateString('de-DE',
        { day: '2-digit', month: '2-digit', year: 'numeric' })
    : '';
  const hdr = `<div class="v-card-hdr">
    <span class="v-person">${escHtml(issue.person)}</span>
    <span class="badge-typ" style="background:${ti.dim};color:${ti.main}">${escHtml(ti.label)}</span>
    <span class="v-date">${escHtml(dateStr)}</span>
    <span class="badge-issue-type ${escHtml(issue.issueType)}">${escHtml(issueTypeLabel(issue.issueType))}</span>
  </div>`;

  if (issue.skipped) {
    return `<div class="v-card v-card-skipped" data-issue-idx="${idx}">${hdr}
      <div class="v-card-body"><div style="display:flex;gap:8px;align-items:center">
        <span class="v-skip-note">&#x2192; Übersprungen</span>
        <button class="btn btn-sm v-unskip" data-issue-idx="${idx}">Zurücksetzen</button>
      </div></div></div>`;
  }

  let body = '';
  if (issue.issueType === 'open-start') {
    const startTime = escHtml(fmtTime(issue.mainEntry.zeitstempel));
    const defStop   = issue.logicalDate ? `${issue.logicalDate}T16:00` : '';
    const linkedHtml = issue.linked.map((lk, li) => {
      const lti = _TYPE_MAP[lk.logType] || { label: lk.logType, main: '#9ca3af' };
      return `<label class="v-linked-label">
        <input type="checkbox" class="v-linked-check"
          data-issue-idx="${idx}" data-linked-idx="${li}" checked>
        <span style="color:${lti.main}">${escHtml(lti.label)}</span> ebenfalls beenden
      </label>`;
    }).join('');
    body = `<div class="v-info">Eingestempelt: ${startTime} &mdash; kein Stop vorhanden</div>
      <div class="v-fix-row">
        <span class="v-fix-label">Stop-Zeit</span>
        <input type="datetime-local" class="v-time-input" id="v-stop-${idx}"
          value="${escHtml(defStop)}" step="60">
      </div>
      ${linkedHtml ? `<div class="v-linked-group">${linkedHtml}</div>` : ''}
      <div class="v-card-ftr">
        <button class="btn btn-sm btn-primary v-fix-open-start" data-issue-idx="${idx}">✓ Speichern</button>
        <button class="btn btn-sm v-skip" data-issue-idx="${idx}">→ Überspringen</button>
        <button class="btn btn-sm btn-danger v-delete-start" data-issue-idx="${idx}">✗ Start löschen</button>
      </div>`;
  } else if (issue.issueType === 'orphan-stop') {
    const stopTime = escHtml(fmtTime(issue.mainEntry.zeitstempel));
    const defStart = issue.logicalDate ? `${issue.logicalDate}T08:00` : '';
    body = `<div class="v-info">Stop vorhanden (${stopTime}) &mdash; kein Start gefunden</div>
      <div class="v-fix-row">
        <span class="v-fix-label">Start-Zeit</span>
        <input type="datetime-local" class="v-time-input" id="v-start-${idx}"
          value="${escHtml(defStart)}" step="60">
      </div>
      <div class="v-card-ftr">
        <button class="btn btn-sm btn-primary v-fix-orphan-stop" data-issue-idx="${idx}">✓ Speichern</button>
        <button class="btn btn-sm v-skip" data-issue-idx="${idx}">→ Überspringen</button>
        <button class="btn btn-sm btn-danger v-delete-stop" data-issue-idx="${idx}">✗ Stop löschen</button>
      </div>`;
  } else if (issue.issueType === 'double-start') {
    const [e0, e1] = issue.entries;
    const t0 = escHtml(fmtTime(e0.zeitstempel)), t1 = escHtml(fmtTime(e1.zeitstempel));
    body = `<div class="v-info">Zwei Starts: ${t0} und ${t1} &mdash; kein Stop dazwischen</div>
      <div class="v-card-ftr">
        <button class="btn btn-sm btn-danger v-delete-first-start" data-issue-idx="${idx}">✗ ${t0} löschen</button>
        <button class="btn btn-sm btn-danger v-delete-second-start" data-issue-idx="${idx}">✗ ${t1} löschen</button>
        <button class="btn btn-sm v-skip" data-issue-idx="${idx}">→ Überspringen</button>
      </div>`;
  } else if (issue.issueType === 'auto-stop-review') {
    const stopTime  = escHtml(fmtTime(issue.mainEntry.zeitstempel));
    const startTime = issue.startEntry ? escHtml(fmtTime(issue.startEntry.zeitstempel)) : '?';
    const durMs     = issue.startEntry
      ? (new Date(issue.mainEntry.zeitstempel) - new Date(issue.startEntry.zeitstempel))
      : (issue.mainEntry.dauer_ms || 0);
    const reasonLbl = escHtml(autoReasonLabel(issue.autoReason));
    const defStop   = isoToLocalInput(issue.mainEntry.zeitstempel);
    body = `<div class="v-info">
        <strong>${reasonLbl}</strong> &mdash;
        Start ${startTime} &rarr; Auto-Stop ${stopTime} (${escHtml(fmtMs(durMs))})
      </div>
      <div class="v-fix-row">
        <span class="v-fix-label">Stop anpassen</span>
        <input type="datetime-local" class="v-time-input" id="v-auto-stop-${idx}"
          value="${escHtml(defStop)}" step="60">
      </div>
      <div class="v-card-ftr">
        <button class="btn btn-sm btn-primary v-confirm-auto" data-issue-idx="${idx}">✓ Korrekt</button>
        <button class="btn btn-sm v-adjust-auto" data-issue-idx="${idx}">🕐 Anpassen &amp; bestätigen</button>
        <button class="btn btn-sm v-skip" data-issue-idx="${idx}">→ Überspringen</button>
      </div>`;
  } else if (issue.issueType === 'short-pair') {
    const [sp0, sp1] = issue.entries;
    const durMs = new Date(sp1.zeitstempel) - new Date(sp0.zeitstempel);
    body = `<div class="v-info">Dauer: ${escHtml(fmtMs(durMs))} (${escHtml(fmtTime(sp0.zeitstempel))} &ndash; ${escHtml(fmtTime(sp1.zeitstempel))})</div>
      <div class="v-fix-row-double">
        <div class="v-fix-row">
          <span class="v-fix-label">Von</span>
          <input type="datetime-local" class="v-time-input" id="v-sp-start-${idx}"
            value="${isoToLocalInput(sp0.zeitstempel)}" step="60">
        </div>
        <div class="v-fix-row">
          <span class="v-fix-label">Bis</span>
          <input type="datetime-local" class="v-time-input" id="v-sp-stop-${idx}"
            value="${isoToLocalInput(sp1.zeitstempel)}" step="60">
        </div>
      </div>
      <div class="v-card-ftr">
        <button class="btn btn-sm btn-primary v-fix-short-pair" data-issue-idx="${idx}">✓ Speichern</button>
        <button class="btn btn-sm btn-danger v-delete-pair" data-issue-idx="${idx}">✗ Paar löschen</button>
        <button class="btn btn-sm v-skip" data-issue-idx="${idx}">→ Überspringen</button>
      </div>`;
  }

  return `<div class="v-card" data-issue-idx="${idx}">${hdr}
    <div class="v-card-body">${body}</div></div>`;
}

async function performSave(hrefs, issuesToResolve) {
  _validationSaving = true;
  try {
    await savePifHrefs(hrefs);
    const resolved = new Set(issuesToResolve);
    validationIssues = validationIssues.filter(i => !resolved.has(i));
    renderValidationPanel();
  } catch (err) {
    showToast('Fehler beim Speichern: ' + err.message);
  } finally {
    _validationSaving = false;
  }
}

// ─── Paired-Start finden (für dauer_ms-Neuberechnung) ─────────────────────────
function findPairedStart(stopEntry) {
  const stopTs = new Date(stopEntry.zeitstempel).getTime();
  return logData.log
    .filter(e => !e.deleted && !sameEntryId(e.id, stopEntry.id) && e.nutzer === stopEntry.nutzer &&
                 e.typ === stopEntry.typ && e.aktion === 'start' &&
                 new Date(e.zeitstempel).getTime() <= stopTs)
    .sort((a,b) => new Date(b.zeitstempel) - new Date(a.zeitstempel))[0];
}
function findNextPairedStop(startEntry) {
  const startTs = new Date(startEntry.zeitstempel).getTime();
  return logData.log
    .filter(e => !e.deleted && !sameEntryId(e.id, startEntry.id) && e.nutzer === startEntry.nutzer &&
                 e.typ === startEntry.typ && e.aktion === 'stop' &&
                 new Date(e.zeitstempel).getTime() >= startTs)
    .sort((a,b) => new Date(a.zeitstempel) - new Date(b.zeitstempel))[0];
}

// ─── Mutationen ───────────────────────────────────────────────────────────────
function commit(fn) {
  fn();
  logData.log.sort((a,b) => new Date(a.zeitstempel) - new Date(b.zeitstempel));
  logData.count = logData.log.length;
  editingId = null;
  markDirty();
  pushHistory();
  renderAll();
}

// Paart Anwesenheits-Einträge chronologisch zu Blöcken. Ein Start ohne Stop bleibt
// als offener Block erhalten (stop: null), verwaiste Stops werden ignoriert.
function _anwBlocks(anwEntries) {
  const sorted = [...anwEntries].sort((a, b) => new Date(a.zeitstempel) - new Date(b.zeitstempel));
  const blocks = [];
  let open = null;
  for (const e of sorted) {
    if (e.aktion === 'start') {
      if (open) blocks.push({ start: open, stop: null });   // Doppel-Start → vorheriger bleibt offen
      open = e;
    } else if (open) {
      blocks.push({ start: open, stop: e });
      open = null;
    }
  }
  if (open) blocks.push({ start: open, stop: null });
  return blocks;
}

// Plant, wie die Anwesenheit für ein neues Dienst-Zeitfenster sichergestellt wird.
// `entries` ist die Datenbasis, in der der Dienst landet (geladenes Log ODER der
// frisch geholte Ziel-PIF) — deshalb als Parameter statt Zugriff auf logData.
// Semantik: eine überlappende Anwesenheit gilt als vorhanden; deckt sie das Fenster
// nicht komplett ab, wird sie erweitert statt einen zweiten Block anzulegen.
// Gibt { add: [neue Einträge], update: [geänderte Kopien bestehender Einträge] } zurück.
function planAnwesenheitCoverage(entries, nutzer, typ, vonIso, bisIso) {
  const plan = { add: [], update: [] };
  if (typ === 'anwesenheit' || !getServiceTypes().has(typ)) return plan;

  const vonMs = new Date(vonIso).getTime();
  const bisMs = new Date(bisIso).getTime();
  if (!(bisMs > vonMs)) return plan;

  const blocks = _anwBlocks((entries || []).filter(
    e => !e.deleted && e.nutzer === nutzer && e.typ === 'anwesenheit'));

  const overlapping = blocks.filter(b => {
    const s = new Date(b.start.zeitstempel).getTime();
    const t = b.stop ? new Date(b.stop.zeitstempel).getTime() : Infinity;
    return s < bisMs && t > vonMs;
  }).sort((a, b) => new Date(a.start.zeitstempel) - new Date(b.start.zeitstempel));

  if (!overlapping.length) {
    plan.add.push(
      { id: genId(), nutzer, typ: 'anwesenheit', aktion: 'start', zeitstempel: vonIso },
      { id: genId(), nutzer, typ: 'anwesenheit', aktion: 'stop',  zeitstempel: bisIso, dauer_ms: bisMs - vonMs }
    );
    return plan;
  }

  // Ränder auf das Dienstfenster ausdehnen; ein offener Block bekommt keinen Stop
  // angedichtet (die Person ist laut Datenlage noch anwesend).
  const patched = new Map();
  const patch = e => {
    const key = String(e.id);
    if (!patched.has(key)) patched.set(key, { ...e });
    return patched.get(key);
  };
  const first = overlapping[0];
  const last  = overlapping[overlapping.length - 1];

  if (new Date(first.start.zeitstempel).getTime() > vonMs) patch(first.start).zeitstempel = vonIso;
  if (last.stop && new Date(last.stop.zeitstempel).getTime() < bisMs) patch(last.stop).zeitstempel = bisIso;

  for (const b of new Set([first, last])) {
    if (!b.stop) continue;
    const sIso = (patched.get(String(b.start.id)) || b.start).zeitstempel;
    const tIso = (patched.get(String(b.stop.id))  || b.stop ).zeitstempel;
    const dur  = new Date(tIso) - new Date(sIso);
    if (patched.has(String(b.start.id)) || patched.has(String(b.stop.id))) {
      if (b.stop.dauer_ms !== dur) patch(b.stop).dauer_ms = dur;
    }
  }

  plan.update = [...patched.values()];
  return plan;
}

// Toast-Zusatz für das Ergebnis der Anwesenheits-Prüfung.
function _anwSuffix(info) {
  if (info?.added)    return ' (+ Anwesenheit)';
  if (info?.extended) return ' (Anwesenheit erweitert)';
  return '';
}

function addPair(nutzer, typ, vonIso, bisIso) {
  const durMs = new Date(bisIso) - new Date(vonIso);
  const pairEntries = () => ([
    { id: genId(), nutzer, typ, aktion: 'start', zeitstempel: vonIso },
    { id: genId(), nutzer, typ, aktion: 'stop',  zeitstempel: bisIso, dauer_ms: durMs },
  ]);
  // Die Anwesenheits-Prüfung braucht die Daten der Zieldatei. Bei Cloud-Zielen liegen
  // die erst nach dem GET vor, deshalb entscheidet dort _saveEntriesToCloudPif.
  const ensureAnw = { nutzer, typ, vonIso, bisIso };

  // PIF-Modus: Einträge für eine andere Person direkt in deren PIF schreiben
  const targetUserId = nutzerToUserId(nutzer);
  if (cloudIsPIF && cloudFileUrl && logData?.userId && targetUserId && targetUserId !== logData.userId) {
    const pairMonth = monthFromIso(vonIso);
    const creds     = getCloudCreds();
    if (pairMonth && creds) {
      _saveEntriesToCloudPif(targetUserId, pairMonth, pairEntries(), creds, ensureAnw)
        .then(info => showToast(`Paar für ${nutzer} in ${pairMonth}-PIF gespeichert${_anwSuffix(info)}`))
        .catch(e => showToast(`Fehler für ${nutzer}: ` + e.message));
      return;
    }
  }

  // Feature: Paar in richtigen Monats-PIF schreiben wenn Monat ≠ geladener File
  const pairMonth   = monthFromIso(vonIso);
  const loadedMonth = (cloudIsPIF && cloudFileUrl) ? pifMonthFromKey(cloudFileUrl) : null;
  const userId      = logData?.userId || null;
  const creds       = getCloudCreds();

  if (loadedMonth && pairMonth && pairMonth !== loadedMonth && userId && creds) {
    _saveEntriesToCloudPif(userId, pairMonth, pairEntries(), creds, ensureAnw)
      .then(info => showToast(`Paar in ${pairMonth}-PIF gespeichert${_anwSuffix(info)}`))
      .catch(e => showToast('Fehler beim Speichern: ' + e.message));
    return;
  }

  const plan = planAnwesenheitCoverage(logData?.log, nutzer, typ, vonIso, bisIso);
  commit(() => {
    logData.log.push(...pairEntries(), ...plan.add);
    for (const u of plan.update) {
      const e = logData.log.find(x => sameEntryId(x.id, u.id));
      if (e) Object.assign(e, u);
    }
  });
  if (plan.add.length)         showToast('Anwesenheit automatisch ergänzt');
  else if (plan.update.length) showToast('Bestehende Anwesenheit erweitert');
}

// Holt einen Monats-PIF aus der Cloud (erstellt ihn falls nicht vorhanden) und fügt Einträge hinzu.
// 3-way merge mit leerem Snapshot: rein additive Operation — wir behaupten keinen
// Vorzustand, sondern mischen unsere neuen Einträge in den frischen Cloud-Stand.
// Schließt das Race-Window zwischen GET und PUT analog zu saveToCloud / savePifHrefs.
// mergeWithFreshCloud dedupliziert automatisch (Tablet-Push während unserer Operation
// bleibt erhalten, Doppelklick/Retry kommt nicht zu Duplikaten).
// `ensureAnw` = { nutzer, typ, vonIso, bisIso } prüft die Anwesenheits-Abdeckung gegen
// den frisch geholten Ziel-PIF (nicht gegen die im Editor geladene Datei — die gehört
// zu einem anderen Nutzer/Monat und würde immer "keine Anwesenheit vorhanden" liefern).
// Gibt { added, extended } zurück.
async function _saveEntriesToCloudPif(userId, month, entries, creds, ensureAnw = null) {
  const base = cloudDavBase(creds);
  const auth = cloudAuth(creds);
  const url  = `${base}/lgc_pif_${userId}_${month}.json`;

  // GET aktueller Cloud-Stand (404 → neuer PIF wird gleich angelegt)
  let pif;
  let freshEntries = [];
  const r = await fetch(url, { headers: { Authorization: auth }, cache: 'no-store' });
  if (r.ok) {
    pif = await r.json();
    freshEntries = Array.isArray(pif.entries) ? pif.entries : [];
  } else if (r.status === 404) {
    pif = { version: 1, userId, month, entries: [] };
  } else {
    throw new Error(`HTTP ${r.status}`);
  }

  const info = { added: 0, extended: 0 };
  let outEntries = entries;
  if (ensureAnw) {
    const plan = planAnwesenheitCoverage(
      freshEntries, ensureAnw.nutzer, ensureAnw.typ, ensureAnw.vonIso, ensureAnw.bisIso);
    // plan.update trägt die Ids bestehender Einträge → mergeWithFreshCloud ersetzt sie.
    outEntries  = [...entries, ...plan.add, ...plan.update];
    info.added    = plan.add.length / 2;
    info.extended = plan.update.length ? 1 : 0;
  }

  // 3-way merge: snapshot leer → keine Deletes, nur Adds; freshEntries bleibt
  // vollständig erhalten (inkl. evtl. zwischenzeitlicher Tablet-Pushes).
  pif.entries = mergeWithFreshCloud(freshEntries, outEntries, []);

  const putR = await fetch(url, {
    method: 'PUT',
    headers: { Authorization: auth, 'Content-Type': 'application/json' },
    body: JSON.stringify(buildPifOutput(pif), null, 2),
  });
  if (!putR.ok) throw new Error(`PUT HTTP ${putR.status}`);
  return info;
}

function addSingle(nutzer, typ, aktion, zeitstempel) {
  // PIF-Modus: Einträge für eine andere Person direkt in deren PIF schreiben
  const targetUserId = nutzerToUserId(nutzer);
  if (cloudIsPIF && cloudFileUrl && logData?.userId && targetUserId && targetUserId !== logData.userId) {
    const month = monthFromIso(zeitstempel);
    const creds = getCloudCreds();
    if (month && creds) {
      _saveEntriesToCloudPif(targetUserId, month, [{ id: genId(), nutzer, typ, aktion, zeitstempel }], creds)
        .then(() => showToast(`Eintrag für ${nutzer} in ${month}-PIF gespeichert`))
        .catch(e => showToast(`Fehler für ${nutzer}: ` + e.message));
      return;
    }
  }
  commit(() => {
    const entry = { id: genId(), nutzer, typ, aktion, zeitstempel };
    if (aktion === 'stop') {
      const ts = new Date(zeitstempel).getTime();
      const pairedStart = logData.log
        .filter(e => !e.deleted && e.nutzer === nutzer && e.typ === typ && e.aktion === 'start' &&
                     new Date(e.zeitstempel).getTime() <= ts)
        .sort((a, b) => new Date(b.zeitstempel) - new Date(a.zeitstempel))[0];
      if (pairedStart) entry.dauer_ms = ts - new Date(pairedStart.zeitstempel).getTime();
    }
    logData.log.push(entry);
  });
}

function saveEdit(id) {
  const nutzer = document.getElementById('ei-nutzer').value.trim();
  const typ    = document.getElementById('ei-typ').value;
  const aktion = document.getElementById('ei-aktion').value;
  const tsVal  = document.getElementById('ei-ts').value;
  if (!nutzer || !tsVal) return;
  const current = getEntryById(id);
  if (!current) return;
  const zeitstempel = localInputToIso(tsVal);
  const draft = { ...current, nutzer, typ, aktion, zeitstempel };

  if (aktion === 'stop') {
    const paired = findPairedStart(draft);
    const laterStart = logData.log
      .filter(e => !e.deleted && !sameEntryId(e.id, draft.id) && e.nutzer === draft.nutzer &&
                   e.typ === draft.typ && e.aktion === 'start' &&
                   new Date(e.zeitstempel).getTime() > new Date(draft.zeitstempel).getTime())
      .sort((a, b) => new Date(a.zeitstempel) - new Date(b.zeitstempel))[0];
    if (!paired && laterStart) {
      showToast('Stop darf nicht vor Start liegen');
      return;
    }
  } else {
    const nextStop = findNextPairedStop(draft);
    const earlierStop = logData.log
      .filter(e => !e.deleted && !sameEntryId(e.id, draft.id) && e.nutzer === draft.nutzer &&
                   e.typ === draft.typ && e.aktion === 'stop' &&
                   new Date(e.zeitstempel).getTime() < new Date(draft.zeitstempel).getTime())
      .sort((a, b) => new Date(b.zeitstempel) - new Date(a.zeitstempel))[0];
    if (!nextStop && earlierStop) {
      showToast('Start darf nicht nach Stop liegen');
      return;
    }
  }

  commit(() => {
    const e = getEntryById(id);
    if (!e) return;
    e.nutzer = nutzer; e.typ = typ; e.aktion = aktion; e.zeitstempel = zeitstempel;
    // Auto-Eintrag von Hand editiert → als bearbeitet/geprüft markieren.
    // auto/autoReason bleiben als Historie erhalten; confirmed+editedAt markieren den
    // Eingriff (Badge wird "Auto ✓") und nehmen den Eintrag aus der Auto-Stop-Prüfschleife.
    if (e.auto) {
      e.confirmed = true;
      e.editedAt  = new Date().toISOString();
    }
    if (aktion === 'stop') {
      const paired = findPairedStart(e);
      if (paired) {
        const dur = new Date(e.zeitstempel) - new Date(paired.zeitstempel);
        e.dauer_ms = dur;
      } else {
        delete e.dauer_ms;
      }
    } else {
      delete e.dauer_ms;
      // Recalc paired stop
      const stop = findNextPairedStop(e);
      if (stop) {
        const dur = new Date(stop.zeitstempel) - new Date(zeitstempel);
        stop.dauer_ms = dur;
      }
    }
  });
}

// Soft-delete: markiert den Eintrag als gelöscht (Tombstone), entfernt ihn nicht
// physisch. So überlebt die Markierung den Sync-Roundtrip mit dem Tablet — das
// Tablet pushed den lokalen Eintrag nicht wieder hoch, weil seine ID weiterhin
// im PIF (mit deleted-Flag) vorhanden ist.
function deleteEntry(id) {
  const now = new Date().toISOString();
  commit(() => {
    logData.log = logData.log.map(e =>
      sameEntryId(e.id, id) ? { ...e, deleted: true, deletedAt: now } : e
    );
  });
}

// ─── Export ───────────────────────────────────────────────────────────────────
function exportJSON() {
  const out = { ...logData, exported: new Date().toISOString(), count: logData.log.length };
  const blob = new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' });
  const a = Object.assign(document.createElement('a'), {
    href: URL.createObjectURL(blob),
    download: `lgc_${logData.logicalDay || 'export'}.json`,
  });
  a.click();
  URL.revokeObjectURL(a.href);
}

// ─── Render ───────────────────────────────────────────────────────────────────
function renderAll() {
  if (!logData) return;
  // Meta
  document.getElementById('inp-logical-day').value = logData.logicalDay || '';
  document.getElementById('entry-count').textContent = `${logData.log.length} Einträge`;
  document.getElementById('btn-export').disabled = false;
  // Validation
  const issues = validatePairs(logData.log);
  const badge = document.getElementById('v-badge');
  badge.style.display = '';
  if (issues.size === 0) {
    badge.textContent = '✓ Alle Paare vollständig';
    badge.className = 'v-badge ok';
  } else {
    badge.textContent = `⚠ ${issues.size} offene Einträge`;
    badge.className = 'v-badge warn';
  }
  // Panels
  document.getElementById('panel-empty').hidden      = true;
  document.getElementById('panel-table').hidden      = activeTab !== 'table';
  document.getElementById('panel-timeline').hidden   = activeTab !== 'timeline';
  document.getElementById('panel-validation').hidden = activeTab !== 'validation';
  // Person filter
  renderPersonFilter();
  // Datalist
  updateDatalist();
  // Content
  if      (activeTab === 'table')    renderTable(issues);
  else if (activeTab === 'timeline') renderTimeline();
}

function renderPersonFilter() {
  const persons = [...new Set(logData.log.filter(e => !e.deleted).map(e => e.nutzer))].filter(Boolean).sort();
  document.getElementById('person-filter').innerHTML =
    `<button class="filter-btn${filterPerson === null ? ' active' : ''}" data-p="">Alle</button>` +
    persons.map(p =>
      `<button class="filter-btn${filterPerson === p ? ' active' : ''}"
        data-p="${escHtml(p)}">${escHtml(p)}</button>`
    ).join('');
}

function visibleLog() {
  const live = logData.log.filter(e => !e.deleted);
  return filterPerson ? live.filter(e => e.nutzer === filterPerson) : live;
}

function sortByTimestamp(entries) {
  return [...entries].sort((a, b) => new Date(a.zeitstempel) - new Date(b.zeitstempel));
}

function renderTable(issues) {
  const log = sortByTimestamp(visibleLog());
  let html = '';
  for (const e of log) {
    const hasIssue = issues.has(e.id);
    const isEditing = sameEntryId(editingId, e.id);
    const ti = _TYPE_MAP[e.typ] || { logType: e.typ, label: e.typ, main: '#888', dim: 'rgba(128,128,128,.15)' };
    const safeId = escHtml(String(e.id));
    // Für Edit-Dropdown: alle bekannten Typen + ggf. den aktuellen, falls unbekannt
    const editOpts = [
      ...(_TYPE_MAP[e.typ] ? [] : [ti]),
      ..._TYPES,
    ].map(t => `<option value="${escHtml(t.logType)}"${e.typ===t.logType?' selected':''}>${escHtml(t.label)}</option>`).join('');

    if (isEditing) {
      html += `<tr class="edit-row" data-id="${safeId}">
        <td><span class="${hasIssue ? 'pair-warn' : 'pair-ok'}">${hasIssue ? '⚠' : '✓'}</span></td>
        <td><input class="edit-input" id="ei-nutzer" list="known-persons-list" value="${escHtml(e.nutzer)}" style="min-width:140px"></td>
        <td><select class="edit-input" id="ei-typ" style="min-width:150px">${editOpts}</select></td>
        <td><select class="edit-input" id="ei-aktion">
          <option value="start"${e.aktion==='start'?' selected':''}>start</option>
          <option value="stop"${e.aktion==='stop'?' selected':''}>stop</option>
        </select></td>
        <td><input type="datetime-local" class="edit-input" id="ei-ts" value="${isoToLocalInput(e.zeitstempel)}" step="60" style="min-width:170px"></td>
        <td class="dur-cell">${e.aktion==='stop' ? fmtMs(e.dauer_ms) : '—'}</td>
        <td class="act-cell">
          <button class="btn btn-sm btn-primary btn-save" data-id="${safeId}">✓</button>
          <button class="btn btn-sm btn-cancel">✕</button>
        </td>
      </tr>`;
    } else {
      html += `<tr class="${hasIssue ? 'row-warn' : ''}" data-id="${safeId}">
        <td><span class="${hasIssue ? 'pair-warn' : 'pair-ok'}" title="${hasIssue ? 'Kein passendes Gegenstück' : 'Paar vollständig'}">${hasIssue ? '⚠' : '✓'}</span></td>
        <td>${e.nutzer ? escHtml(e.nutzer) : '<em style="color:var(--text-3)">—</em>'}</td>
        <td><span class="badge-typ" style="background:${ti.dim};color:${ti.main}">${escHtml(ti.label)}</span></td>
        <td><span class="badge-aktion ${e.aktion}">${e.aktion}</span>${(() => {
          if (!e.auto) return '';
          const reason = autoReasonLabel(e.autoReason);
          if (e.confirmed) {
            return ` <span class="badge-auto confirmed" title="${escHtml(reason)} – geprüft &amp; bestätigt">Auto ✓</span>`;
          }
          return ` <span class="badge-auto" title="${escHtml(reason)}">Auto</span>`;
        })()}</td>
        <td class="ts-cell">${fmtDatetime(e.zeitstempel)}</td>
        <td class="dur-cell">${e.aktion==='stop' ? fmtMs(e.dauer_ms) : '—'}</td>
        <td class="act-cell">
          <button class="btn btn-sm btn-edit" data-id="${safeId}" title="Bearbeiten">✏</button>
          <button class="btn btn-sm btn-del" data-id="${safeId}" title="Löschen">&#x1F5D1;</button>
        </td>
      </tr>`;
    }
  }
  if (html === '') {
    html = `<tr><td colspan="7" style="text-align:center;padding:32px;color:var(--text-3)">Keine Einträge</td></tr>`;
  }
  document.getElementById('log-tbody').innerHTML = html;
}

function renderTimeline() {
  const log = visibleLog();
  const el = document.getElementById('timeline-view');
  if (log.length === 0) { el.innerHTML = '<div class="tl-empty">Keine Einträge</div>'; return; }

  const allTs = log.map(e => new Date(e.zeitstempel).getTime()).filter(t => !isNaN(t));
  const tMin = Math.min(...allTs);
  const tMax = Math.max(...allTs);
  const tRange = tMax - tMin || 3600000;

  const persons = [...new Set(log.map(e => e.nutzer))].sort();

  // Axis
  let axisHtml = '<div class="tl-axis">';
  for (let i = 0; i <= 4; i++) {
    const ts = tMin + tRange * i / 4;
    axisHtml += `<span class="tl-tick" style="left:${(i/4*100).toFixed(1)}%">${fmtTime(new Date(ts).toISOString())}</span>`;
  }
  axisHtml += '</div>';

  // Legend (nur verwendete Typen, in Config-Reihenfolge)
  const usedLogTypes = new Set(log.map(e => e.typ));
  const legendHtml = '<div class="tl-legend">' +
    _TYPES.filter(ti => usedLogTypes.has(ti.logType)).map(ti =>
      `<div class="tl-legend-item"><div class="tl-legend-dot" style="background:${ti.main}"></div>${escHtml(ti.label)}</div>`
    ).join('') +
    '</div>';

  // Alle im Log vorkommenden Typen in Config-Reihenfolge (dann Rest)
  const orderedTypes = [
    ..._TYPES.filter(ti => usedLogTypes.has(ti.logType)),
    ...[...usedLogTypes].filter(lt => !_TYPE_MAP[lt]).map(lt => ({
      logType: lt, label: lt, main: '#888', dim: 'rgba(128,128,128,.15)',
    })),
  ];

  let rowsHtml = '';
  for (const person of persons) {
    const pLog = log.filter(e => e.nutzer === person);
    for (const ti of orderedTypes) {
      const typ = ti.logType;
      const tLog = pLog.filter(e => e.typ === typ).sort((a,b) => new Date(a.zeitstempel) - new Date(b.zeitstempel));
      if (tLog.length === 0) continue;

      let segs = '';
      let openStart = null;
      for (const e of tLog) {
        if (e.aktion === 'start') {
          openStart = e;
        } else if (e.aktion === 'stop' && openStart) {
          const s = new Date(openStart.zeitstempel).getTime();
          const en = new Date(e.zeitstempel).getTime();
          const left = ((s - tMin) / tRange * 100).toFixed(2);
          const width = ((en - s) / tRange * 100).toFixed(2);
          segs += `<div class="tl-seg" style="left:${left}%;width:${width}%;background:${ti.main}"
            title="${escHtml(person)} · ${escHtml(ti.label)} · ${fmtTime(openStart.zeitstempel)}–${fmtTime(e.zeitstempel)} (${fmtMs(e.dauer_ms)})"></div>`;
          openStart = null;
        }
      }
      if (openStart) {
        const s = new Date(openStart.zeitstempel).getTime();
        const left = ((s - tMin) / tRange * 100).toFixed(2);
        const width = ((tMax - s) / tRange * 100).toFixed(2);
        segs += `<div class="tl-seg tl-seg-open" style="left:${left}%;width:${width}%;background:${ti.main}" title="Offen – kein Stop"></div>`;
      }

      rowsHtml += `<div class="tl-row">
        <div class="tl-label">
          <div class="tl-person" title="${escHtml(person)}">${escHtml(person)}</div>
          <div class="tl-ltype" style="color:${ti.main}">${escHtml(ti.label)}</div>
        </div>
        <div class="tl-track">${segs}</div>
      </div>`;
    }
  }

  el.innerHTML = `<div class="tl-header">
      <span class="tl-date">${escHtml(logData.logicalDay || '')}</span>
      <span class="tl-range">${fmtTime(new Date(tMin).toISOString())} – ${fmtTime(new Date(tMax).toISOString())}</span>
    </div>
    ${legendHtml}
    ${axisHtml}
    ${rowsHtml}`;
}

// ─── Add modal ────────────────────────────────────────────────────────────────
function switchAddMode(mode) {
  addMode = mode;
  document.getElementById('add-modal-title').textContent =
    mode === 'pair' ? 'Neues Eintragspaar' : 'Neuer Einzeleintrag';
  document.getElementById('add-mode-pair').classList.toggle('active', mode === 'pair');
  document.getElementById('add-mode-single').classList.toggle('active', mode === 'single');
  document.getElementById('add-pair-section').style.display   = mode === 'pair'   ? '' : 'none';
  document.getElementById('add-single-section').style.display = mode === 'single' ? '' : 'none';
}

function openAddModal() {
  const day = logData.logicalDay || new Date().toISOString().slice(0,10);
  populatePersonsList();
  document.getElementById('add-typ').value     = _TYPES[0]?.logType || '';
  document.getElementById('add-von').value     = `${day}T08:00`;
  document.getElementById('add-bis').value     = `${day}T12:00`;
  document.getElementById('add-ts').value      = isoToLocalInput(new Date().toISOString());
  document.getElementById('add-aktion').value  = 'stop';
  switchAddMode('pair');
  updateDurPreview();
  document.getElementById('modal-add').showModal();
}
function updateDurPreview() {
  const von = document.getElementById('add-von').value;
  const bis = document.getElementById('add-bis').value;
  if (!von || !bis) { document.getElementById('dur-preview').textContent = 'Dauer: —'; return; }
  const ms = new Date(bis) - new Date(von);
  document.getElementById('dur-preview').textContent =
    ms > 0 ? `Dauer: ${fmtMs(ms)}` : 'Bis muss nach Von liegen';
}

// ─── Init ─────────────────────────────────────────────────────────────────────
buildTypeMaps();
populateTypSelect();

// ─── Event listeners ──────────────────────────────────────────────────────────
document.getElementById('btn-load').addEventListener('click', () =>
  document.getElementById('file-input').click());
document.getElementById('file-input').addEventListener('change', e => {
  if (e.target.files[0]) loadFile(e.target.files[0]);
  e.target.value = '';
});
document.getElementById('btn-new').addEventListener('click', newFile);
document.getElementById('btn-export').addEventListener('click', exportJSON);
document.getElementById('btn-undo').addEventListener('click', undo);
document.getElementById('btn-redo').addEventListener('click', redo);

document.getElementById('btn-cloud-load').addEventListener('click', openCloudPicker);
document.getElementById('btn-cloud-save').addEventListener('click', saveToCloud);
document.getElementById('btn-validate-all').addEventListener('click', fetchAndValidate);
document.getElementById('validation-cards').addEventListener('click', async e => {
  // "Alle zurücksetzen" button is not inside a [data-issue-idx] card
  if (e.target.closest('#btn-reset-skip')) {
    validationIssues.forEach(i => { i.skipped = false; });
    renderValidationPanel();
    return;
  }

  const card = e.target.closest('[data-issue-idx]');
  if (!card) return;
  const idx = parseInt(card.dataset.issueIdx);
  if (isNaN(idx)) return;
  const issue = validationIssues[idx];
  if (!issue) return;

  if (e.target.closest('.v-skip')) {
    issue.skipped = true;
    renderValidationPanel();
    return;
  }
  if (e.target.closest('.v-unskip')) {
    issue.skipped = false;
    renderValidationPanel();
    return;
  }

  if (_validationSaving) return;

  if (e.target.closest('.v-fix-open-start')) {
    const inp = document.getElementById(`v-stop-${idx}`);
    if (!inp?.value) { showToast('Bitte Stop-Zeit eingeben.'); return; }
    const stopIso = localInputToIso(inp.value);
    if (new Date(stopIso) <= new Date(issue.mainEntry.zeitstempel)) {
      showToast('Stop-Zeit muss nach dem Start liegen.'); return;
    }
    const checks = [...document.querySelectorAll(`.v-linked-check[data-issue-idx="${idx}"]`)];
    const linkedToFix = checks
      .filter(cb => cb.checked)
      .map(cb => issue.linked[parseInt(cb.dataset.linkedIdx)])
      .filter(Boolean);
    applyOpenStartFix(issue, stopIso, linkedToFix);
    const hrefs = [issue.pifHref, ...linkedToFix.map(l => l.pifHref)];
    await performSave(hrefs, [issue, ...linkedToFix]);
    return;
  }

  if (e.target.closest('.v-delete-start')) {
    if (!confirm(`Start-Eintrag von ${issue.person} (${issue.logType}) löschen?`)) return;
    applyDeleteFix(issue);
    await performSave([issue.pifHref], [issue]);
    return;
  }

  if (e.target.closest('.v-fix-orphan-stop')) {
    const inp = document.getElementById(`v-start-${idx}`);
    if (!inp?.value) { showToast('Bitte Start-Zeit eingeben.'); return; }
    const startIso = localInputToIso(inp.value);
    if (new Date(startIso) >= new Date(issue.mainEntry.zeitstempel)) {
      showToast('Start-Zeit muss vor dem Stop liegen.'); return;
    }
    applyOrphanStopFix(issue, startIso);
    await performSave([issue.pifHref], [issue]);
    return;
  }

  if (e.target.closest('.v-delete-stop')) {
    if (!confirm(`Stop-Eintrag von ${issue.person} (${issue.logType}) löschen?`)) return;
    applyDeleteFix(issue);
    await performSave([issue.pifHref], [issue]);
    return;
  }

  if (e.target.closest('.v-delete-first-start')) {
    if (!confirm(`Start-Eintrag (${fmtTime(issue.entries[0].zeitstempel)}) von ${issue.person} löschen?`)) return;
    applyDoubleStartFix(issue, issue.entries[0].id);
    await performSave([issue.entries[0].pifHref], [issue]);
    return;
  }

  if (e.target.closest('.v-delete-second-start')) {
    if (!confirm(`Start-Eintrag (${fmtTime(issue.entries[1].zeitstempel)}) von ${issue.person} löschen?`)) return;
    applyDoubleStartFix(issue, issue.entries[1].id);
    await performSave([issue.entries[1].pifHref], [issue]);
    return;
  }

  if (e.target.closest('.v-confirm-auto')) {
    applyAutoStopConfirmFix(issue);
    await performSave([issue.pifHref], [issue]);
    return;
  }

  if (e.target.closest('.v-adjust-auto')) {
    const inp = document.getElementById(`v-auto-stop-${idx}`);
    if (!inp?.value) { showToast('Bitte Stop-Zeit eingeben.'); return; }
    const newStopIso = localInputToIso(inp.value);
    if (issue.startEntry && new Date(newStopIso) <= new Date(issue.startEntry.zeitstempel)) {
      showToast('Stop-Zeit muss nach dem Start liegen.'); return;
    }
    // Cross-Month-Check: wenn der neue logische Monat von der Quell-PIF abweicht,
    // verschieben statt in-place editieren.
    const currentMonth = pifMonthFromKey(issue.pifHref);
    const newMonth     = logicalMonthFromIso(newStopIso);
    if (currentMonth && newMonth && currentMonth !== newMonth) {
      _validationSaving = true;
      try {
        await applyAutoStopAdjustFixCrossMonth(issue, newStopIso, newMonth);
        validationIssues = validationIssues.filter(i => i !== issue);
        renderValidationPanel();
        showToast(`Eintrag in ${newMonth}-PIF verschoben (Tombstone in ${currentMonth}).`);
      } catch (err) {
        showToast('Fehler beim Verschieben: ' + err.message);
      } finally {
        _validationSaving = false;
      }
      return;
    }
    applyAutoStopAdjustFix(issue, newStopIso);
    await performSave([issue.pifHref], [issue]);
    return;
  }

  if (e.target.closest('.v-fix-short-pair')) {
    const inpS = document.getElementById(`v-sp-start-${idx}`);
    const inpE = document.getElementById(`v-sp-stop-${idx}`);
    if (!inpS?.value || !inpE?.value) { showToast('Bitte beide Zeiten eingeben.'); return; }
    const newStartIso = localInputToIso(inpS.value);
    const newStopIso  = localInputToIso(inpE.value);
    if (new Date(newStopIso) <= new Date(newStartIso)) {
      showToast('Bis muss nach Von liegen.'); return;
    }
    applyShortPairFix(issue, newStartIso, newStopIso);
    const hrefs = [...new Set([issue.entries[0].pifHref, issue.entries[1].pifHref])];
    await performSave(hrefs, [issue]);
    return;
  }

  if (e.target.closest('.v-delete-pair')) {
    if (!confirm(`Paar von ${issue.person} (${issue.logType}) löschen?`)) return;
    applyDeleteFix(issue);
    const hrefs = [...new Set(issue.entries.map(en => en.pifHref))];
    await performSave(hrefs, [issue]);
    return;
  }
});
document.getElementById('cloud-cancel').addEventListener('click', () =>
  document.getElementById('modal-cloud').close());
document.getElementById('cloud-confirm').addEventListener('click', () => {
  const href = document.getElementById('cloud-file-select').value;
  document.getElementById('modal-cloud').close();
  if (href) loadFromCloud(href);
});

document.getElementById('inp-logical-day').addEventListener('change', e => {
  if (!logData || logData.logicalDay === e.target.value) return;
  logData.logicalDay = e.target.value;
  markDirty();
  pushHistory();
  renderAll();
});

// Tabs
document.querySelectorAll('.tab-btn').forEach(btn => btn.addEventListener('click', () => {
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  activeTab = btn.dataset.tab;
  document.getElementById('panel-table').hidden      = activeTab !== 'table';
  document.getElementById('panel-timeline').hidden   = activeTab !== 'timeline';
  document.getElementById('panel-validation').hidden = activeTab !== 'validation';
  document.getElementById('panel-empty').hidden      = logData !== null || activeTab === 'validation';
  if (activeTab === 'validation') renderValidationPanel();
  else if (logData) renderAll();
}));

// Person filter (event delegation)
document.getElementById('person-filter').addEventListener('click', e => {
  const btn = e.target.closest('.filter-btn');
  if (!btn) return;
  filterPerson = btn.dataset.p || null;
  renderAll();
});

// Table delegation
document.getElementById('log-tbody').addEventListener('click', e => {
  const editBtn  = e.target.closest('.btn-edit');
  const saveBtn  = e.target.closest('.btn-save');
  const cancelBtn= e.target.closest('.btn-cancel');
  const delBtn   = e.target.closest('.btn-del');
  if (editBtn)  { editingId = editBtn.dataset.id; renderTable(validatePairs(logData.log)); }
  if (saveBtn)  { saveEdit(saveBtn.dataset.id); }
  if (cancelBtn){ editingId = null; renderTable(validatePairs(logData.log)); }
  if (delBtn) {
    if (confirm('Eintrag löschen?')) deleteEntry(delBtn.dataset.id);
  }
});

// Clear all
document.getElementById('btn-clear-all').addEventListener('click', () => {
  if (!logData) return;
  const count = logData.log.length;
  if (!count) { showToast('Keine Einträge vorhanden.'); return; }
  document.getElementById('clear-count').textContent =
    count + (count === 1 ? ' Eintrag' : ' Einträge');
  document.getElementById('modal-clear').showModal();
});
document.getElementById('clear-cancel').addEventListener('click', () =>
  document.getElementById('modal-clear').close());
document.getElementById('clear-confirm').addEventListener('click', () => {
  document.getElementById('modal-clear').close();
  // Bei PIF-Dateien: Tombstones statt physisches Leeren — sonst pushed das Tablet
  // alle gelöschten Einträge beim nächsten Sync wieder hoch.
  if (cloudIsPIF) {
    const now = new Date().toISOString();
    commit(() => {
      logData.log = logData.log.map(e =>
        e.deleted ? e : { ...e, deleted: true, deletedAt: now }
      );
    });
  } else {
    commit(() => { logData.log = []; });
  }
});

// Add modal
document.getElementById('btn-add-pair').addEventListener('click', openAddModal);
document.getElementById('add-mode-pair').addEventListener('click', () => switchAddMode('pair'));
document.getElementById('add-mode-single').addEventListener('click', () => switchAddMode('single'));
document.getElementById('add-von').addEventListener('input', updateDurPreview);
document.getElementById('add-bis').addEventListener('input', updateDurPreview);
document.getElementById('add-cancel').addEventListener('click', () =>
  document.getElementById('modal-add').close());
document.getElementById('add-select-all').addEventListener('click', () => {
  document.querySelectorAll('#add-persons-list input[type=checkbox]')
    .forEach(cb => cb.checked = true);
});
document.getElementById('add-select-none').addEventListener('click', () => {
  document.querySelectorAll('#add-persons-list input[type=checkbox]')
    .forEach(cb => cb.checked = false);
});
document.getElementById('add-confirm').addEventListener('click', () => {
  const checked = [...document.querySelectorAll('#add-persons-list input[type=checkbox]:checked')]
    .map(cb => cb.value);
  const typ = document.getElementById('add-typ').value;
  if (checked.length === 0) { showToast('Bitte mindestens eine Person auswählen.'); return; }
  if (addMode === 'single') {
    const aktion = document.getElementById('add-aktion').value;
    const ts     = document.getElementById('add-ts').value;
    if (!ts) { showToast('Bitte Zeitpunkt ausfüllen.'); return; }
    document.getElementById('modal-add').close();
    for (const nutzer of checked) addSingle(nutzer, typ, aktion, localInputToIso(ts));
  } else {
    const von = document.getElementById('add-von').value;
    const bis = document.getElementById('add-bis').value;
    if (!von || !bis) { showToast('Bitte Von und Bis ausfüllen.'); return; }
    const ms = new Date(bis) - new Date(von);
    if (ms <= 0) { showToast('Bis muss nach Von liegen.'); return; }
    document.getElementById('modal-add').close();
    for (const nutzer of checked) addPair(nutzer, typ, localInputToIso(von), localInputToIso(bis));
  }
});

document.getElementById('btn-cleanup').addEventListener('click', () =>
  document.getElementById('modal-cleanup').showModal());
document.getElementById('cleanup-cancel').addEventListener('click', () =>
  document.getElementById('modal-cleanup').close());
document.getElementById('cleanup-cloud-btn').addEventListener('click', runMonthCleanupCloud);
document.getElementById('cleanup-dir-btn').addEventListener('click', runMonthCleanupDirectory);

// Keyboard shortcuts
document.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
  if ((e.ctrlKey || e.metaKey) && (e.key === 'y' || (e.key === 'z' && e.shiftKey))) { e.preventDefault(); redo(); }
  if (e.key === 'Escape') {
    document.getElementById('modal-add').close();
    if (editingId !== null) { editingId = null; if (logData) renderTable(validatePairs(logData.log)); }
  }
});

// Drag & drop
document.addEventListener('dragover', e => {
  e.preventDefault();
  document.getElementById('main-area').classList.add('drop-active');
});
document.addEventListener('dragleave', e => {
  if (!e.relatedTarget || e.relatedTarget === document.documentElement)
    document.getElementById('main-area').classList.remove('drop-active');
});
document.addEventListener('drop', e => {
  e.preventDefault();
  document.getElementById('main-area').classList.remove('drop-active');
  const file = e.dataTransfer.files[0];
  if (file?.name.endsWith('.json')) loadFile(file);
  else if (file) showToast('Bitte eine .json Datei ablegen.');
});

// ── Service Worker registrieren (PWA-Installierbarkeit) ───────────────────────
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('./sw.js').catch(err => {
    console.warn('SW-Registrierung fehlgeschlagen:', err);
  });
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    showToast('App-Update installiert – wird neu geladen…');
    setTimeout(() => location.reload(), 2000);
  });
}

// Version im Header anzeigen (Quelle: version.js)
try {
  const _ve = document.getElementById('hdr-version');
  if (_ve && typeof APP_VERSION === 'string') _ve.textContent = 'v' + APP_VERSION;
} catch {}
