import * as HID from './hid.js';
import { Keyboard, KeyType } from './protocol.js';
import * as Cat from './catalog.js';
import * as Mac from './macros.js';
import { transformMacroTiming, macroTimingStats, recordMacroEvent, repeatMacroEvents } from './macro-timing.js';
import { saveMacrosVerified } from './macro-save.js';
import { SHORTCUTS,compileShortcut } from './macro-templates.js';
import { DraftTransport,readDraftSnapshot } from './draft.js';
import { transferDraftToKeyboard,captureKeyboardToDraft,hardwareBackupToDraft,restoreDeviceBackupToKeyboard } from './draft-transfer.js';
import { androidShell, connectAndroid, diagnose, deepTest } from './android.js';
import {
  profileLabel, loadProfileNames, saveProfileNames,
  loadVerifySetting, saveVerifySetting,
  applyLightPresetVerified, writeKeyVerified
} from './new-settings.js';
import { validateImport } from './config-guard.js';
import { importValidatedConfig } from './import-transaction.js';
import { safeResetMacros,safeFactoryReset } from './safe-reset.js';
import { StudioController } from './studio-ui.js';
import { MacroHistory } from './macro-editor.js';
import { saveBackupJson } from './file-backup.js';

const $ = (id) => document.getElementById(id);
const START_PREPARE = new URLSearchParams(location.search).has('prepare');

let studioController=null;
const state = {
  transport: null,
  kb: null,
  layout: null,
  config: null,
  keys: [],        // { type, code1, code2, code3 } por indice fisico
  colors: [],      // [r,g,b] por indice fisico
  macros: [],
  macrosLoaded: false,
  light: null,
  lightBeforeQuick: null,
  profileNames: [],
  profile: 0,
  layer: 0,
  selectedKey: -1,
  selectedMacro: 0,
  recording: false,
  macroTimingUndo: null,
  macroEditHistories: new Map(),
  recordPreviousTime: null,
  recordedKeys: new Set(),
};

// ---------------------------------------------------------------- utilidades

let toastTimer;
function toast(msg, bad = false) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.toggle('bad', bad);
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 2600);
}

async function guard(fn, what = 'den Vorgang') {
  try {
    return await fn();
  } catch (err) {
    console.error(err);
    const message = `Fehler bei ${what}: ${err.message}`;
    toast(message, true);
    if (androidShell()) log(message, true);
    throw err;
  }
}

const hex2 = (n) => n.toString(16).padStart(2, '0');
const toHex = ([r, g, b]) => `#${hex2(r)}${hex2(g)}${hex2(b)}`;
const fromHex = (s) => [
  parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16),
];

function hsvToRgb(h, s, v) {          // h 0-360, s/v 0-1
  const c = v * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = v - c;
  const t = [[c, x, 0], [x, c, 0], [0, c, x], [0, x, c], [x, 0, c], [c, 0, x]][
    Math.floor(h / 60) % 6
  ];
  return t.map((n) => Math.round((n + m) * 255));
}

function rgbToHsv([r, g, b]) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let h = 0;
  if (d) {
    if (max === r) h = 60 * (((g - b) / d) % 6);
    else if (max === g) h = 60 * ((b - r) / d + 2);
    else h = 60 * ((r - g) / d + 4);
  }
  if (h < 0) h += 360;
  return { h, s: max ? d / max : 0, v: max };
}

// ------------------------------------------------------------- compatibilidad

function checkSupport() {
  const note = $('supportNote');
  const secure = window.isSecureContext;
  if (androidShell()) {
    note.className = 'note';
    note.innerHTML =
      '<b>Android-App.</b> Der USB-Zugriff erfolgt direkt über die App, ' +
      'unabhängig von WebHID und Chrome.<br><br>' +
      'Schliesse das Makropad über USB-C (OTG) an, tippe auf Verbinden und bestätige die USB-Berechtigung ' +
      'von Android.';
    $('btnAnyDevice').hidden = true;
    $('btnUsbDiag').hidden = false;
    return true;
  }
  $('btnAnyDevice').hidden = !HID.hidSupported();
  if (!secure) {
    note.className = 'note bad';
    note.innerHTML =
      'Diese Seite muss über <b>HTTPS</b> (oder über localhost). ' +
      'Ohne sichere Verbindung blockiert der Browser den Gerätezugriff.' + diagnostics();
    $('connectBtn').disabled = true;
    return false;
  }
  if (!HID.hidSupported()) {
    note.className = 'note bad';
    note.innerHTML =
      '<b>Dieser Browser unterstützt kein WebHID.</b><br><br>' + advice() + diagnostics();
    $('connectBtn').disabled = true;
    return false;
  }
  note.className = 'note';
  note.innerHTML =
    'WebHID verfügbar. Schliesse das Makropad per USB-C (OTG) an und tippe auf Verbinden. ' +
    'Falls keine Geräte angezeigt werden, prüfe das Datenkabel und ob ' +
    'USB-Hostmodus am Smartphone aktiv ist.' + diagnostics();
  return true;
}

/** Version de Chromium sobre la que corre el navegador, sea cual sea la marca. */
function engine() {
  const ua = navigator.userAgent;
  let version = 0;
  const brands = (navigator.userAgentData && navigator.userAgentData.brands) || [];
  for (const b of brands) {
    if (/Chromium|Google Chrome/i.test(b.brand)) {
      version = Math.max(version, parseInt(b.version, 10) || 0);
    }
  }
  if (!version) {
    const m = ua.match(/Chrom(?:e|ium)\/(\d+)/);
    version = m ? Number(m[1]) : 0;
  }
  return {
    version,
    android: /Android/i.test(ua),
    scheme: /Edg\//.test(ua) ? 'edge' : /OPR\//.test(ua) ? 'opera' : 'chrome',
  };
}

// WebHID en Android esta en fase DevTrial, asi que no tiene una casilla propia
// en chrome://flags: se enciende con el interruptor general de funciones web
// experimentales. Algunas compilaciones anaden ademas una casilla dedicada.
const FLAG_STEPS =
  '<ol class="steps tight">' +
  '<li>Öffne <code>chrome://flags</code> in diesem Browser.</li>' +
  '<li>Suche nach <b>experimental</b> und stelle <b>Experimental Web Platform features</b> ' +
  'auf <b>Enabled</b>.</li>' +
  '<li>Suche auch nach <b>hid</b>. Aktiviere WebHID, falls diese Option angezeigt wird.</li>' +
  '<li>Tippe auf <b>Relaunch</b> und kehre anschliessend hierher zurück.</li>' +
  '</ol>';

/** El primer paso concreto que le toca a este navegador en concreto. */
function advice() {
  const { version, android } = engine();
  if (!android) {
    return 'Auf dem Computer funktioniert dies mit Chrome, Edge oder Opera. Firefox und Safari ' +
      'unterstützen kein WebHID.';
  }
  if (version >= 154) {
    return `Dein Browser basiert auf Chromium ${version}, mit WebHID, ` +
      'die Funktion ist jedoch noch nicht aktiviert.<br><br>' + FLAG_STEPS;
  }
  return `Dein Browser basiert auf Chromium ${version || 'unbekannt'}, aber WebHID ` +
    'steht auf Android erst ab Chromium <b>154</b>.<br><br>' +
    'Zum Testen installiere <b>Chrome Beta</b> oder <b>Chrome Dev</b> aus dem ' +
    'Play Store: Die Testversionen können parallel installiert werden. ' +
    'Danach:<br><br>' + FLAG_STEPS +
    '<br>Oder warte auf eine offiziell unterstützte Version.';
}

function diagnostics() {
  const { version, android } = engine();
  const yes = (b) => (b ? 'ja' : 'nein');
  return '<br><br><span class="diag">Diagnose: Chromium ' +
    `${version || '?'} · Android ${yes(android)} · HTTPS ${yes(window.isSecureContext)} ` +
    `· navigator.hid ${yes('hid' in navigator)}</span>`;
}

// -------------------------------------------------------------------- conexion

/** Mensaje persistente en la pantalla inicial; el toast se va demasiado rapido. */
function log(html, bad = false) {
  const el = $('connectLog');
  el.className = 'note' + (bad ? ' bad' : '');
  el.innerHTML = html;
  el.classList.remove('hidden');
}

const NOT_FOUND =
  'Der Browser hat kein kompatibles Makropad gefunden.<br><br>' +
  'Prüfe der Reihe nach:<br>' +
  '<ol class="steps tight">' +
  '<li>Das Makropad muss bereits mit dem Smartphone verbunden sein <b>bevor</b> du auf Verbinden tippst.</li>' +
  '<li>Das USB-Kabel muss Daten übertragen können. Einige USB-C-Kabel übertragen nur Strom.</li>' +
  '<li>Android fragt beim Verbinden nach der USB-Zugriffsberechtigung. ' +
  'Bestätige die Anfrage. Falls sie nicht erscheint, stecke das Makropad erneut ein.</li>' +
  '<li>Leuchtende LEDs bestätigen nur die Stromversorgung, ' +
  'nicht die Datenverbindung.</li>' +
  '</ol>' +
  'Wenn das Gerät weiterhin fehlt, tippe auf <b>Makropad nicht gefunden</b> für die Liste ' +
  'aller vom Browser erkannten USB-Geräte.';

async function openDraft() {
  await guard(async () => {
    if (state.transport) await disconnect(true);
    state.transport = await new DraftTransport(localStorage).open();
    await afterOpen(null);
    toast('Vorbereitung auf diesem Gerät lokal geöffnet');
  }, 'die Vorbereitung');
}

async function connect() {
  if (state.transport) {
    const wasDraft = !!state.transport.isDraft;
    await disconnect(true);
    if (!wasDraft) return;
  }
  await guard(async () => {
    let device = null;
    if (androidShell()) {
      try {
        state.transport = await connectAndroid((msg) => log(msg));
      } catch (err) {
        // El mensaje lleva formato y pasos; el aviso corto se queda corto.
        log(err.message, true);
        return;
      }
    } else {
      device = (await HID.knownDevices())[0];
      try {
        if (device) state.transport = await new HID.Transport(device).open();
      } catch {
        device = null;   // autorizado bevor pero ya no responde
      }
      if (!state.transport) {
        log('Geräteauswahl des Browsers wird geöffnet …');
        device = await HID.pickDevice();
        if (!device) {
          log(NOT_FOUND, true);
          return;
        }
        state.transport = await new HID.Transport(device).open();
      }
    }
    await afterOpen(device);
  }, 'die Verbindung');
}

/** Lectura inicial del teclado, comun a los dos caminos de conexion. */
async function afterOpen(device) {
  state.kb = new Keyboard(state.transport);
  log('USB-Schnittstelle geöffnet. Gerätekonfiguration wird gelesen …');
  console.info('MP_STAGE getConfig');
  state.config = await state.kb.getConfig();
  console.info('MP_STAGE getConfig_OK');
  log('Gerätekonfiguration gelesen. Layout und Beleuchtung werden geladen …');
  state.profile = state.config.profile || 0;
  state.layer = 0;

  try {
    state.layout = await Cat.loadLayout(state.transport.key);
  } catch {
    state.layout = genericLayout();
    toast('Layout unbekannt: Es wird eine Standardanordnung verwendet');
  }
  console.info('MP_STAGE getLight');
  state.light = await state.kb.getLight();
  console.info('MP_STAGE getLight_OK');
  log('Beleuchtung gelesen. Tasten und Farben werden geladen …');
  await reloadKeys();
  console.info('MP_STAGE keys_OK');

  if (device) {
    navigator.hid.addEventListener('disconnect', (e) => {
      if (e.device === device) disconnect(true);
    });
  }

  $('connectLog').classList.add('hidden');
  renderConnected();
}

/**
 * Selector sin filtros. Responde a la pregunta importante: el navegador no ve
 * nada por USB, o si lo ve pero este modelo no esta en la lista conocida.
 */
async function scanAny() {
  let ficha = '';
  try {
    log('USB-Geräteliste wird geöffnet …');
    const device = await HID.pickAnyDevice();
    if (!device) {
      log(
        'Die Geräteliste ist leer. Das Smartphone erkennt ' +
        'kein USB-Gerät. Prüfe das Datenkabel, ' +
        'den OTG-Adapter und die Android-USB-Berechtigung.', true
      );
      return;
    }
    const d = HID.describeDevice(device);
    const known = await HID.isKnown(device);
    ficha =
      `<b>${d.productName}</b><br>` +
      `<span class="diag">VID ${d.vendorId} · PID ${d.productId}<br>` +
      `Sammlungen: ${d.collections.join(', ') || 'keine'}</span><br><br>`;

    log(ficha + (known
      ? 'Dieses Modell ist bekannt. Verbindung wird hergestellt …'
      : 'Dieses Modell ist nicht in der Geräteliste enthalten. Verbindung wird trotzdem ' +
        'versucht.'), !known);

    state.transport = await new HID.Transport(device).open();
    await afterOpen(device);
  } catch (err) {
    if (err && err.name === 'NotFoundError') {
      log(ficha + 'Geräteauswahl ohne Auswahl geschlossen.', true);
      return;
    }
    log(
      ficha + `Kommunikation mit dem Gerät fehlgeschlagen: ${err.message}<br><br>` +
      'Wenn die Angaben oben zu deinem Makropad gehören, können wir das Modell ' +
      'zur Liste ergänzen.', true
    );
  }
}

/**
 * Un solo diagnostico que lo hace todo, en el orden util: primero escuchar el
 * teclado mientras el usuario pulsa teclas, que es lo que distingue si el
 * problema es de lectura o de protocolo, y despues el estado del canal.
 */
function runDiagnose() {
  log(
    '<b>Drücke wiederholt die Tasten des Makropads</b> und drehe den Regler während ' +
    'der nächsten Sekunden. Der Bildschirm reagiert während der Messung möglicherweise verzögert.'
  );
  // Un respiro para que el aviso se pinte bevor de bloquear el hilo.
  setTimeout(() => {
    const lines = [];
    const hex = (n) => n.toString(16).padStart(4, '0');

    const deep = deepTest(2500);
    console.info('MP_DIAG_DEEP', JSON.stringify(deep));
    if (deep.error) {
      lines.push(deep.error);
    } else {
      lines.push(`<b>${deep.device.name}</b> ` +
        `${hex(deep.device.vendorId)}:${hex(deep.device.productId)}`);
      for (const i of deep.report.interfaces || []) {
        lines.push(`if ${i.iface} · sub ${i.subclass} · toma ${i.claim || i.skip || i.error}`);
        if (i.setInterface !== undefined) {
          lines.push(`&nbsp;&nbsp;setInterface: ${i.setInterface}`);
        }
        if (i.control) lines.push(`&nbsp;&nbsp;control: ${i.control}`);
        if (i.escuchaBulk) lines.push(`&nbsp;&nbsp;<b>Bulk-Leseversuch: ${i.escuchaBulk}</b>`);
        if (i.escuchaRequest) lines.push(`&nbsp;&nbsp;<b>USB-Request-Leseversuch: ${i.escuchaRequest}</b>`);
        if (i.escrito !== undefined) lines.push(`&nbsp;&nbsp;gesendet: ${i.escrito}`);
        if (i.respuesta) lines.push(`&nbsp;&nbsp;Antwort: ${i.respuesta}`);
      }
      if (deep.report.error) lines.push(deep.report.error);
    }

    const result = diagnose();
    console.info('MP_DIAG_REPORT', JSON.stringify(result));
    if (!result.error) {
      for (const { report } of result) {
        if (report.error) { lines.push(report.error); continue; }
        lines.push(`<br>${report.modelo} · Android ${report.android} · fd ${report.fd}`);
        lines.push(`Standarddeskriptor: ${report.control} · setConfig ${report.setConfig}`);
      }
    }
    log('<span class="diag">' + lines.join('<br>') + '</span>');
  }, 1500);
}


function genericLayout() {
  const keys = [];
  for (let i = 0; i < 12; i++) {
    keys.push({
      x: (i % 4) * 1.1, y: Math.floor(i / 4) * 1.1, w: 1, h: 1,
      index: i, name: 'K' + i, state: 1, type: 32, code: 0,
    });
  }
  return {
    name: 'Standard', light: [], customkey: 'v1',
    layouts: { width: 4.4, height: 3.4, key_index_max: 12, keys },
  };
}

async function disconnect(silent = false) {
  try { await state.transport?.close(); } catch { /* ya cerrado */ }
  state.transport = null;
  state.kb = null;
  state.macrosLoaded = false;
  state.macroTimingUndo = null;
  state.recording = false;
  state.recordPreviousTime = null;
  state.recordedKeys.clear();
  state.lightBeforeQuick = null;
  $('main').classList.add('hidden');
  $('tabs').classList.add('hidden');
  $('welcome').classList.remove('hidden');
  $('connectBtn').textContent = 'Verbinden';
  $('statusDot').classList.remove('on');
  $('deviceName').textContent = 'Nicht verbunden';
  $('deviceSub').textContent = 'Zum Starten verbinden';
  if (!silent) toast('Makropad getrennt');
}

function renderConnected() {
  $('welcome').classList.add('hidden');
  $('main').classList.remove('hidden');
  $('tabs').classList.remove('hidden');
  const drafting = !!state.transport.isDraft;
  $('connectBtn').textContent = drafting ? 'USB verbinden' : 'Trennen';
  $('statusDot').classList.toggle('on', !drafting);
  $('deviceName').textContent = state.transport.productName || state.transport.key;
  const c = state.config;
  state.profileNames = loadProfileNames(localStorage, state.transport.key, c.profileCount);
  state.lightBeforeQuick = null;
  $('deviceSub').textContent = drafting
    ? 'Offline vorbereitet · lokal gespeichert · nichts auf Hardware geschrieben'
    : `Firmware ${c.firmware} · ${c.profileCount} Profile · ${c.layerCount} Ebenen`;
  renderProfiles();
  renderBoard();
  renderLight();
  renderSettings();
  studioController?.render();
}

// ------------------------------------------------------------------ Profile

function renderProfiles() {
  const { profileCount, layerCount } = state.config;
  const profRow = $('profileRow');
  profRow.innerHTML = '';
  for (let i = 0; i < profileCount; i++) {
    const b = document.createElement('button');
    b.className = 'chip' + (i === state.profile ? ' on' : '');
    b.textContent = profileLabel(i, state.profileNames);
    b.onclick = () => selectProfile(i);
    profRow.appendChild(b);
  }
  const layRow = $('layerRow');
  layRow.innerHTML = '';
  const names = ['Standardebene', 'Fn-Ebene', 'Ebene 3', 'Ebene 4'];
  for (let i = 0; i < layerCount; i++) {
    const b = document.createElement('button');
    b.className = 'chip' + (i === state.layer ? ' on' : '');
    b.textContent = names[i] || 'Ebene ' + (i + 1);
    b.onclick = () => selectLayer(i);
    layRow.appendChild(b);
  }
}

async function selectProfile(i) {
  if (i === state.profile) return;
  await guard(async () => {
    await state.kb.setProfile(i);
    state.profile = i;
    await reloadKeys();
    renderProfiles();
    renderBoard();
  }, 'den Profilwechsel');
}

async function selectLayer(i) {
  if (i === state.layer) return;
  await guard(async () => {
    state.layer = i;
    await reloadKeys();
    renderProfiles();
    renderBoard();
  }, 'den Ebenenwechsel');
}

async function reloadKeys() {
  const n = state.layout.layouts.key_index_max;
  state.keys = await state.kb.readKeys(n, state.layer);
  state.colors = await state.kb.readColors(n);
  state.selectedKey = -1;
  $('keyDetail').hidden = true;
}

// -------------------------------------------------------------------- teclado

function renderBoard() {
  const L = state.layout.layouts;
  const board = $('board');
  board.innerHTML = '';
  // Los layouts oficiales son muy anchos; en vertical se estiran un poco para
  // que las teclas sigan siendo legibles y faciles de tocar.
  const ratio = Math.max(L.height / L.width, 0.42);
  board.style.paddingTop = ratio * 100 + '%';
  requestAnimationFrame(() => {
    const unit = board.clientWidth / L.width;
    board.style.fontSize = Math.max(9, Math.min(16, unit * 0.34)) + 'px';
  });

  // El dibujo solo situa cada tecla; la funcion asignada se lee en la lista.
  const short = boardLabels(L);

  for (const k of L.keys) {
    if (k.state === 201) continue;
    const el = document.createElement('div');
    el.className = 'key' + (k.state === 0 ? ' knob' : '');
    el.style.left = (k.x / L.width) * 100 + '%';
    el.style.top = (k.y / L.height) * 100 + '%';
    el.style.width = (k.w / L.width) * 100 + '%';
    el.style.height = (k.h / L.height) * 100 + '%';
    el.dataset.index = k.index;
    if (k.index === state.selectedKey) el.classList.add('on');

    el.append(document.createTextNode(short[k.index] || ''));

    const rgb = state.colors[k.index];
    if (rgb && (rgb[0] || rgb[1] || rgb[2])) {
      const sw = document.createElement('span');
      sw.className = 'swatch';
      sw.style.background = toHex(rgb);
      el.appendChild(sw);
    }
    el.onclick = () => selectKey(k.index);
    board.appendChild(el);
  }
  renderKeyList();
}

/**
 * Nombre de posicion de cada tecla. El campo `name` del layout guarda la
 * funcion de fabrica, no la posicion, asi que se numeran de izquierda a
 * derecha y la rueda se nombra por su papel.
 */
/** Etiqueta corta para el dibujo: numero de tecla o simbolo de la rueda. */
function boardLabels(L) {
  const visible = L.keys.filter((k) => k.state !== 201);
  const byX = (a, b) => a.x - b.x || a.y - b.y;
  const out = {};
  visible.filter((k) => k.state !== 0).sort(byX)
    .forEach((k, i) => { out[k.index] = String(i + 1); });
  const knobs = visible.filter((k) => k.state === 0).sort(byX);
  const marks = knobs.length === 3 ? ['◀', '●', '▶'] : null;
  knobs.forEach((k, i) => { out[k.index] = marks ? marks[i] : '●'; });
  return out;
}

function positionNames(L) {
  const visible = L.keys.filter((k) => k.state !== 201);
  const byX = (a, b) => a.x - b.x || a.y - b.y;
  const names = {};
  const pads = visible.filter((k) => k.state !== 0).sort(byX);
  pads.forEach((k, i) => { names[k.index] = `Taste ${i + 1}`; });
  const knobs = visible.filter((k) => k.state === 0).sort(byX);
  const knobNames = knobs.length === 3
    ? ['Drehregler links', 'Drehregler drücken', 'Drehregler rechts']
    : knobs.map((_, i) => `Drehregler ${i + 1}`);
  knobs.forEach((k, i) => { names[k.index] = knobNames[i]; });
  return names;
}

/** Lista tocable: en un telefono es mas comodo que el dibujo. */
function renderKeyList() {
  const L = state.layout.layouts;
  const names = positionNames(L);
  const list = $('keyList');
  list.innerHTML = '';
  const order = (k) => (k.state === 0 ? 1 : 0);
  for (const k of [...L.keys].sort((a, b) => order(a) - order(b) || a.x - b.x)) {
    if (k.state === 201) continue;
    const info = state.keys[k.index] || {};
    const row = document.createElement('button');
    row.className = 'key-row' + (k.index === state.selectedKey ? ' on' : '');
    row.onclick = () => selectKey(k.index);

    const dot = document.createElement('span');
    dot.className = 'key-dot';
    dot.style.background = toHex(state.colors[k.index] || [60, 70, 85]);

    const name = document.createElement('span');
    name.className = 'key-name';
    name.textContent = names[k.index] || 'Taste ' + k.index;

    const val = document.createElement('span');
    val.className = 'key-val';
    val.textContent = info.type
      ? Cat.describe(info.type, info.code1, info.code2, info.code3)
      : '—';

    row.append(dot, name, val);
    list.appendChild(row);
  }
}

function selectKey(index) {
  state.selectedKey = index;
  const info = state.keys[index] || { type: 0, code1: 0, code2: 0, code3: 0 };
  const names = positionNames(state.layout.layouts);
  $('keyDetail').hidden = false;
  $('keyDetailTitle').textContent = names[index] || 'Taste ' + index;
  $('keyDetailName').textContent =
    Cat.describe(info.type, info.code1, info.code2, info.code3);
  $('keyDetailValue').textContent =
    `Typ ${info.type} · ${info.code1}, ${info.code2}, ${info.code3}`;
  $('keyColor').value = toHex(state.colors[index] || [255, 255, 255]);
  renderBoard();
}

async function assign(assignment) {
  const i = state.selectedKey;
  if (i < 0) return;
  await guard(async () => {
    if (loadVerifySetting(localStorage, state.transport.key)) {
      state.keys = await writeKeyVerified(
        state.kb, i, state.layer, assignment, state.layout.layouts.key_index_max
      );
    } else {
      await state.kb.writeKey(i, state.layer, assignment);
      state.keys[i] = {
        type: assignment.type,
        code1: assignment.code1 || 0,
        code2: assignment.code2 || 0,
        code3: assignment.code3 || 0,
      };
    }
    closeSheet();
    selectKey(i);
    toast('Taste aktualisiert');
  }, 'die Tastenbelegung');
}

// ------------------------------------------------------------- hoja de teclas

function openSheet(title, build) {
  $('sheetTitle').textContent = title;
  const box = $('sheetContent');
  box.innerHTML = '';
  build(box);
  $('sheet').classList.remove('hidden');
}

function closeSheet() {
  $('sheet').classList.add('hidden');
}

function openAssignSheet() {
  if (state.selectedKey < 0) return;
  const palette = Cat.paletteFor(state.layout);
  openSheet('Funktion auswählen', (box) => {
    const tabs = document.createElement('div');
    tabs.className = 'chips';
    tabs.style.marginBottom = '12px';
    const grid = document.createElement('div');
    grid.className = 'grid-keys';

    const cats = [
      ...palette.map((c) => ({ id: c.id, label: Cat.t(c.id, c.label), keycodes: c.keycodes })),
      { id: 'combo', label: 'Tastenkombination', combo: true },
    ];

    const show = (cat, btn) => {
      [...tabs.children].forEach((c) => c.classList.remove('on'));
      btn.classList.add('on');
      grid.innerHTML = '';
      if (cat.combo) return buildCombo(grid);
      for (const kc of cat.keycodes) {
        const b = document.createElement('button');
        b.textContent = Cat.label(kc) || kc.code || '?';
        b.onclick = () => {
          if (kc.type === KeyType.MOUSE_MOVE) return openCursorSheet();
          if (kc.type === KeyType.CUSTOM) return openSheet('Tastenkombination', buildCombo);
          assign({ type: kc.type, code1: kc.value1, code2: kc.value2, code3: kc.value3 });
        };
        grid.appendChild(b);
      }
    };

    cats.forEach((cat, i) => {
      const b = document.createElement('button');
      b.className = 'chip';
      b.textContent = cat.label;
      b.onclick = () => show(cat, b);
      tabs.appendChild(b);
      if (i === 0) setTimeout(() => show(cat, b), 0);
    });

    box.append(tabs, grid);
  });
}

const MODS = [
  ['Ctrl', 0x01], ['Shift', 0x02], ['Alt', 0x04], ['Win', 0x08],
  ['RCtrl', 0x10], ['RShift', 0x20], ['RAlt', 0x40], ['RWin', 0x80],
];

function buildCombo(box) {
  const cur = state.keys[state.selectedKey] || {};
  let mask = cur.type === KeyType.KEYBOARD ? cur.code1 : 0;

  const p = document.createElement('p');
  p.className = 'muted small';
  p.textContent = 'Wähle zuerst die Zusatztasten und danach die Haupttaste.';
  const mods = document.createElement('div');
  mods.className = 'mods';
  MODS.forEach(([name, bit]) => {
    const b = document.createElement('button');
    b.textContent = name;
    if (mask & bit) b.classList.add('on');
    b.onclick = () => { mask ^= bit; b.classList.toggle('on'); };
    mods.appendChild(b);
  });

  const grid = document.createElement('div');
  grid.className = 'grid-keys';
  const basics = Cat.paletteFor(state.layout).find((c) => c.id === '50');
  const none = document.createElement('button');
  none.textContent = 'Nur Zusatztasten';
  none.onclick = () => assign({ type: KeyType.KEYBOARD, code1: mask, code2: 0, code3: 0 });
  grid.appendChild(none);
  for (const kc of basics.keycodes) {
    if (kc.type !== KeyType.KEYBOARD || !kc.value2) continue;
    const b = document.createElement('button');
    b.textContent = Cat.label(kc);
    b.onclick = () =>
      assign({ type: KeyType.KEYBOARD, code1: mask, code2: kc.value2, code3: 0 });
    grid.appendChild(b);
  }
  box.append(p, mods, grid);
}

function openCursorSheet() {
  openSheet('Mauszeiger bewegen', (box) => {
    const cur = state.keys[state.selectedKey] || {};
    const d = cur.type === KeyType.MOUSE_MOVE
      ? Cat.decodeCursor(cur.code1, cur.code2, cur.code3)
      : { up: 0, down: 0, left: 0, right: 0 };
    let dir = d.up ? 'up' : d.down ? 'down' : d.left ? 'left' : 'right';
    let step = d.up || d.down || d.left || d.right || 10;

    const dirs = document.createElement('div');
    dirs.className = 'mods';
    [['Oben', 'up'], ['Unten', 'down'], ['Links', 'left'], ['Rechts', 'right']]
      .forEach(([label, id]) => {
        const b = document.createElement('button');
        b.textContent = label;
        if (id === dir) b.classList.add('on');
        b.onclick = () => {
          dir = id;
          [...dirs.children].forEach((c) => c.classList.remove('on'));
          b.classList.add('on');
        };
        dirs.appendChild(b);
      });

    const field = document.createElement('label');
    field.className = 'field';
    field.innerHTML = '<span>Pixel je Tastendruck <b id="cursorVal"></b></span>';
    const range = document.createElement('input');
    range.type = 'range'; range.min = 1; range.max = 255; range.value = step;
    const out = () => field.querySelector('#cursorVal').textContent = range.value;
    range.oninput = out;
    field.appendChild(range);

    const ok = document.createElement('button');
    ok.className = 'btn primary wide';
    ok.textContent = 'Zuweisen';
    ok.onclick = () => assign(Cat.encodeCursor({ [dir]: Number(range.value) }));

    box.append(dirs, field, ok);
    out();
  });
}

// ------------------------------------------------------------------------ luz

function renderLight() {
  const effects = state.layout.light || [];
  const list = $('effectList');
  list.innerHTML = '';
  if (!effects.length) {
    list.innerHTML = '<p class="muted small">Für dieses Layout sind keine Effekte hinterlegt.</p>';
  }
  for (const e of effects) {
    const b = document.createElement('button');
    b.className = 'chip' + (state.light && e.value === state.light.mode ? ' on' : '');
    b.textContent = Cat.t(e.lang, e.name);
    b.onclick = () => guard(async () => {
      state.light = await state.kb.applyEffect(e.value);
      renderLight();
      toast('Effekt angewendet');
    }, 'den Effektwechsel');
    list.appendChild(b);
  }

  const l = state.light;
  if (!l) return;
  $('brightness').value = l.brightness;
  $('brightVal').textContent = l.brightness;
  $('speed').value = l.speed;
  $('speedVal').textContent = l.speed;
  $('direction').checked = !!l.direction;
  $('fixedColor').checked = !!l.color;
  $('colorField').classList.toggle('hidden', !l.color);
  const hsv = { h: (l.h / 255) * 360, s: l.s / 255, v: l.v / 255 };
  $('lightColor').value = toHex(hsvToRgb(hsv.h, hsv.s, Math.max(hsv.v, 0.15)));
}

function pushLight(patch) {
  const before = {...state.light};
  Object.assign(state.light, patch);
  return guard(async () => {
    try {
      await state.kb.setLight(state.light);
      state.light = await state.kb.getLight();
      if (Object.entries(patch).some(([key, value]) => state.light[key] !== value)) {
        throw new Error('Rückleseprüfung fehlgeschlagen');
      }
      renderLight();
    } catch (err) {
      state.light = before;
      renderLight();
      throw err;
    }
  }, 'die Beleuchtungseinstellung');
}

async function quickLight(preset) {
  await guard(async () => {
    const old = {...state.light};
    const updated = await applyLightPresetVerified(state.kb, old, preset);
    state.lightBeforeQuick = old;
    state.light = updated;
    $('btnLightRestore').disabled = false;
    renderLight();
    toast('LED-Einstellung bestätigt');
  }, 'die LED-Schnellwahl');
}

async function restoreLight() {
  if (!state.lightBeforeQuick) return;
  await guard(async () => {
    const previous = {...state.lightBeforeQuick};
    await state.kb.setLight(previous);
    const actual = await state.kb.getLight();
    if (Object.keys(previous).some((key) => actual[key] !== previous[key])) {
      throw new Error('Rückleseprüfung fehlgeschlagen');
    }
    state.light = actual;
    state.lightBeforeQuick = null;
    $('btnLightRestore').disabled = true;
    renderLight();
    toast('LED-Einstellung wiederhergestellt');
  }, 'die LED-Wiederherstellung');
}

// --------------------------------------------------------------------- macros

function activeMacroHistory(slot=state.selectedMacro){
  const events=state.macros[slot]?.events??[];
  let history=state.macroEditHistories.get(slot);
  if(!history||JSON.stringify(history.events)!==JSON.stringify(events)){
    history=new MacroHistory(events);
    state.macroEditHistories.set(slot,history);
  }
  return history;
}
function updateMacroEditButtons(){
  const history=activeMacroHistory();
  $('btnMacroEditUndo').disabled=!history.canUndo;
  $('btnMacroEditRedo').disabled=!history.canRedo;
}
function applyMacroEdit(op){
  const history=activeMacroHistory();
  state.macros[state.selectedMacro].events=history.apply(op);
  renderMacros();
}
function macroEditTravel(direction){
  const history=activeMacroHistory();
  state.macros[state.selectedMacro].events=direction==='undo'?history.undo():history.redo();
  renderMacros();
}

async function ensureMacros() {
  if (state.macrosLoaded) return;
  await guard(async () => {
    toast('Makros werden gelesen …');
    const buf = await state.kb.readMacroBuffer();
    state.macros = Mac.decodeMacros(buf);
    state.macroTimingUndo = null;
    state.macrosLoaded = true;
    renderMacros();
  }, 'das Einlesen der Makros');
}

function renderMacros() {
  const list = $('macroList');
  list.innerHTML = '';
  state.macros.forEach((m, i) => {
    const b = document.createElement('button');
    b.className = 'chip' + (i === state.selectedMacro ? ' on' : '');
    b.textContent = m.name + (m.events.length ? ` (${m.events.length})` : '');
    b.onclick = () => {
      if (state.recording) toggleRecord();
      state.selectedMacro = i;
      renderMacros();
    };
    list.appendChild(b);
  });

  const used = Mac.usedBytes(state.macros);
  $('macroUsage').textContent =
    `${used} von ${Mac.MACRO_CAPACITY} Byte belegt`;

  const macro = state.macros[state.selectedMacro];
  updateMacroEditButtons();
  $('macroTitle').textContent = macro.name;
  const ol = $('macroEvents');
  ol.innerHTML = '';
  if (!macro.events.length) {
    ol.innerHTML = '<li class="empty">Noch keine Ereignisse</li>';
    updateMacroTimingPreview();
    return;
  }
  macro.events.forEach((ev, i) => {
    const li = document.createElement('li');
    const txt = document.createElement('span');
    txt.className = 'txt';
    txt.textContent = `${i + 1}. ${Mac.eventLabel(ev)}`;
    const delay = document.createElement('input');
    delay.type = 'number'; delay.min = 0; delay.max = 65535; delay.value = ev.delay;
    delay.title = 'Verzögerung in ms bis zum nächsten Ereignis';
    delay.oninput = () => {
      try {
        const updated=Math.max(0,Math.min(65535,Math.round(+delay.value||0)));
        const history=activeMacroHistory();
        macro.events=history.apply({type:'setDelay',index:i,delay:updated});
        updateMacroEditButtons();
        updateMacroTimingPreview();
      }catch(error){toast(error.message,true);}
    };
    const up=document.createElement('button');
    up.className='btn ghost small macro-up';up.textContent='↑';up.title='Ereignis nach oben';
    up.disabled=i===0;
    up.onclick=()=>applyMacroEdit({type:'move',from:i,to:i-1});
    const down=document.createElement('button');
    down.className='btn ghost small macro-down';down.textContent='↓';down.title='Ereignis nach unten';
    down.disabled=i===macro.events.length-1;
    down.onclick=()=>applyMacroEdit({type:'move',from:i,to:i+1});
    const duplicate=document.createElement('button');
    duplicate.className='btn ghost small macro-duplicate';duplicate.textContent='+';duplicate.title='Ereignis duplizieren';
    duplicate.onclick=()=>applyMacroEdit({type:'duplicate',indices:[i]});
    const del = document.createElement('button');
    del.className = 'del macro-remove'; del.textContent = '×';del.title='Ereignis entfernen';
    del.onclick = () => applyMacroEdit({type:'remove',index:i});
    li.append(txt, delay, up, down, duplicate, del);
    ol.appendChild(li);
  });
  updateMacroTimingPreview();
}

function macroTimingOptions() {
  return {
    mode: $('macroTimeMode').value,
    speed: Number($('macroSpeed').value),
    startSpeed: Number($('macroStartSpeed').value),
    endSpeed: Number($('macroEndSpeed').value),
    gapMs: Number($('macroTimeMode').value==='stroke' ? $('macroGapMs').value : $('macroUniform').value),
    maxPauseMs: Number($('macroPause').value),
    pressMs: Number($('macroPressMs').value),
    minHoldMs: Number($('macroHold').value),
    minDelayMs: 5,
  };
}

function macroTimingIndices() {
  if ($('macroTimeAll').checked) {
    return state.macros.map((m,i)=>m.events.length ? i : -1).filter(i=>i>=0);
  }
  return state.macros[state.selectedMacro]?.events.length ? [state.selectedMacro] : [];
}

function updateMacroTimingPreview() {
  const mode = $('macroTimeMode').value;
  $('macroSpeedField').classList.toggle('hidden', mode !== 'scale');
  $('macroRampFields').classList.toggle('hidden', mode !== 'ramp');
  $('macroUniformField').classList.toggle('hidden', mode !== 'uniform');
  $('macroPauseField').classList.toggle('hidden', mode !== 'trim');
  $('macroStrokeFields').classList.toggle('hidden', mode !== 'stroke');
  $('macroSpeedValue').textContent = $('macroSpeed').value + '×';
  $('btnUndoMacroTime').disabled = !state.macroTimingUndo;
  $('btnSaveMacros').textContent = state.transport?.isDraft
    ? 'Makros im Arbeitsentwurf speichern' : 'Makros auf dem Gerät speichern';
  $('macroSaveHint').textContent = state.transport?.isDraft
    ? 'Die Übernahme ist rein lokal. Erst die separate, bestätigte Übertragung schreibt auf das k6_n1.'
    : 'Erst das Speichern schreibt auf das Gerät. Vorher wird ein vollständiges Backup angelegt.';

  const macro = state.macros[state.selectedMacro];
  const stats = macroTimingStats(macro?.events ?? []);
  updateMacroRepeatPreview();
  $('macroTimeSummary').textContent =
    `${macro?.name || 'M0'}: ${stats.events} Ereignisse · ${(stats.durationMs/1000).toFixed(2)} s`;
  const indices = macroTimingIndices();
  if (!indices.length) {
    $('btnApplyMacroTime').disabled = true;
    $('macroTimePreview').textContent = 'Kein Makro mit Ereignissen ausgewählt.';
    return;
  }
  try {
    const options = macroTimingOptions();
    const before = indices.reduce((sum,i)=>sum+macroTimingStats(state.macros[i].events).durationMs,0);
    const after = indices.reduce((sum,i)=>
      sum+macroTimingStats(transformMacroTiming(state.macros[i].events, options)).durationMs,0);
    $('btnApplyMacroTime').disabled = false;
    const achieved=options.mode==='scale' && before>0 && after>0 ? before/after : null;
    const effective=achieved===null ? '' : ` · effektiv ${achieved.toFixed(2).replace('.',',')}×`;
    const holdLimited=achieved!==null && options.speed>1 && achieved<options.speed*0.95
      ? ` · Mindest-Haltezeit ${options.minHoldMs} ms begrenzt die Beschleunigung` : '';
    $('macroTimePreview').textContent =
      `Vorschau für ${indices.length} Makro(s): ${(before/1000).toFixed(2)} s → ${(after/1000).toFixed(2)} s${effective}${holdLimited} · noch nicht gespeichert`;
  } catch(err) {
    $('btnApplyMacroTime').disabled = true;
    $('macroTimePreview').textContent = 'Ungültige Einstellung: ' + err.message;
  }
}

function applyMacroTiming() {
  if (state.recording) return toast('Zuerst die Aufzeichnung beenden', true);
  const indices = macroTimingIndices();
  if (!indices.length) return;
  if ($('macroTimeAll').checked &&
    !confirm(`Zeitwerte in ${indices.length} Makros ändern? Die Änderung wird erst beim Speichern übertragen.`)) return;
  try {
    const options = macroTimingOptions();
    const changes = indices.map(i => [i,transformMacroTiming(state.macros[i].events, options)]);
    state.macroTimingUndo = state.macros.map(m => ({...m,events:m.events.map(e=>({...e}))}));
    for (const [i,events] of changes) state.macros[i].events = events;
    renderMacros();
    toast('Tempo im Entwurf geändert – noch nicht auf das Gerät geschrieben');
  } catch(err) { toast(err.message,true); }
}

function undoMacroTiming() {
  if (!state.macroTimingUndo) return;
  state.macros = state.macroTimingUndo;
  state.macroTimingUndo = null;
  renderMacros();
  toast('Letzte Tempoänderung rückgängig');
}

function updateMacroRepeatPreview() {
  const macro=state.macros[state.selectedMacro];
  try {
    const repeat=repeatMacroEvents(
      macro?.events??[],Number($('macroRepeats').value),Number($('macroRepeatGap').value)
    );
    const source=macroTimingStats(macro.events);
    const compiled=macroTimingStats(repeat);
    $('macroRepeatPreview').textContent =
      `${source.events} → ${compiled.events} Ereignisse · ${(compiled.durationMs/1000).toFixed(2)} s · ${compiled.events*4} Byte`;
    $('btnRepeatMacro').disabled=false;
  } catch(err) {
    $('macroRepeatPreview').textContent=err.message;
    $('btnRepeatMacro').disabled=true;
  }
}
function repeatSelectedMacro() {
  if(state.recording)return toast('Aufzeichnung zuerst beenden',true);
  const source=state.macros[state.selectedMacro];
  if(!source?.events.length)return;
  try {
    const updated=repeatMacroEvents(
      source.events,Number($('macroRepeats').value),Number($('macroRepeatGap').value)
    );
    const copied=state.macros.map((m,i)=>({
      ...m,events:i===state.selectedMacro?updated:m.events.map(e=>({...e}))
    }));
    if(Mac.usedBytes(copied)>Mac.MACRO_CAPACITY)throw new Error('Zu viele Ereignisse für den Makrospeicher');
    state.macroTimingUndo=state.macros.map(m=>({...m,events:m.events.map(e=>({...e}))}));
    state.macros=copied;
    renderMacros();
    toast('Wiederholungsmuster erzeugt; erst speichern, um es zu übernehmen');
  }catch(err){toast(err.message,true);}
}

function openEventSheet() {
  openSheet('Ereignis hinzufügen', (box) => {
    const macro = state.macros[state.selectedMacro];
    const add = (ev) => {
      applyMacroEdit({type:'insert',index:macro.events.length,event:{delay:20,...ev}});
      closeSheet();
    };

    const mk = (parent, label, fn) => {
      const b = document.createElement('button');
      b.textContent = label;
      b.onclick = fn;
      parent.appendChild(b);
    };

    const h1 = document.createElement('p');
    h1.className = 'muted small';
    h1.textContent = 'Maus und Mausrad';
    const g1 = document.createElement('div');
    g1.className = 'grid-keys';
    for (const [code, name] of Object.entries(Mac.MOUSE_CODES)) {
      mk(g1, name, () => {
        applyMacroEdit({type:'replace',events:[...macro.events,
          {type:Mac.EV_MOUSE,code:+code,action:1,delay:20},
          {type:Mac.EV_MOUSE,code:+code,action:2,delay:20}]});
        closeSheet();
      });
    }
    mk(g1, 'Drehregler arriba', () => add({ type: Mac.EV_WHEEL_V, code: 1, action: 1 }));
    mk(g1, 'Drehregler abajo', () => add({ type: Mac.EV_WHEEL_V, code: 255, action: 1 }));

    const h2 = document.createElement('p');
    h2.className = 'muted small';
    h2.textContent = 'Tasten (Drücken und Loslassen)';
    const g2 = document.createElement('div');
    g2.className = 'grid-keys';
    const basics = Cat.paletteFor(state.layout).find((c) => c.id === '50');
    for (const kc of basics.keycodes) {
      if (kc.type !== KeyType.KEYBOARD || !kc.value2) continue;
      mk(g2, Cat.label(kc), () => {
        applyMacroEdit({type:'replace',events:[...macro.events,
          {type:Mac.EV_KEY,code:kc.value2,action:1,delay:20},
          {type:Mac.EV_KEY,code:kc.value2,action:2,delay:20}]});
        closeSheet();
      });
    }
    box.append(h1, g1, h2, g2);
  });
}

function toggleRecord() {
  state.recording = !state.recording;
  state.recordPreviousTime = null;
  state.recordedKeys.clear();
  if (state.recording) {
    document.body.tabIndex = -1;
    document.body.focus({preventScroll:true});
  }
  $('btnRecord').textContent = state.recording ? 'Aufzeichnung beenden' : 'Tastatureingaben aufzeichnen';
  toast(state.recording
    ? 'Aufzeichnung läuft: Zeitabstände werden in Echtzeit gemessen'
    : 'Aufzeichnung beendet – Ereignisse vor dem Speichern prüfen');
}

function onRecordKey(e) {
  if (!state.recording || e.repeat) return;
  if (e.target?.closest?.('input, textarea, select, button')) return;
  const code = Cat.BROWSER_TO_HID[e.code];
  if (!code) return;
  if (e.type === 'keydown') {
    if (state.recordedKeys.has(e.code)) return;
    state.recordedKeys.add(e.code);
  } else if (e.type === 'keyup') {
    if (!state.recordedKeys.has(e.code)) return;
    state.recordedKeys.delete(e.code);
  }
  e.preventDefault();
  const macro = state.macros[state.selectedMacro];
  const captured = recordMacroEvent(macro.events, {
    type:Mac.EV_KEY,code,action:e.type==='keydown'?1:2
  },performance.now(),state.recordPreviousTime);
  macro.events = captured.events;
  state.recordPreviousTime = captured.previousTime;
  renderMacros();
}

// -------------------------------------------------------------------- ajustes

function renderSettings() {
  const c = state.config;
  const t = state.transport;
  const rows = [
    ['Produkt', t.productName || '—'],
    ['VID:PID', t.key.replace('_', ':')],
    ['Firmware', t.isDraft ? 'keine Verbindung' : c.firmware],
    ['Protokollversion', c.version],
    ['Profile', c.profileCount],
    ['Ebenen', c.layerCount],
    ['Akku', c.battery ? c.battery + '%' : 'kein Akku'],
    ['Seriennummer', c.serial || '—'],
    ['Tasten', state.layout.layouts.key_index_max],
  ];
  const info = $('deviceInfo');
  info.replaceChildren();
  for (const [name, value] of rows) {
    const title = document.createElement('dt');
    const detail = document.createElement('dd');
    title.textContent = String(name);
    detail.textContent = String(value);
    info.append(title, detail);
  }
  const mins = Math.round((c.autoSleepTime || 0) / 60);
  $('sleepTime').value = mins;
  $('sleepVal').textContent = mins;

  const fields = $('profileNameFields');
  fields.replaceChildren();
  for (let i = 0; i < c.profileCount; i++) {
    const label = document.createElement('label');
    label.className = 'field';
    const heading = document.createElement('span');
    heading.textContent = `Profil ${i + 1}`;
    const input = document.createElement('input');
    input.type = 'text';
    input.maxLength = 24;
    input.placeholder = `Profil ${i + 1}`;
    input.value = state.profileNames[i] || '';
    input.dataset.profileName = String(i);
    label.append(heading, input);
    fields.appendChild(label);
  }
  $('verifyKeyWrites').checked = loadVerifySetting(localStorage, t.key);
  $('draftCard').classList.toggle('hidden', !t.isDraft);
  $('captureCard').classList.toggle('hidden', !!t.isDraft);
  $('transferCard').classList.toggle('hidden', t.isDraft || !localStorage.getItem('macropad:workspace:36ae_246f'));
  $('btnTransferDraft').disabled = !!t.isDraft;
  const currentBackup='macropad:deviceBackup:36ae_246f';
  const historyPrefix='macropad:deviceBackupHistory:36ae_246f:';
  const backupSelect=$('deviceBackupSelect');
  const previouslySelected=backupSelect.value;
  const backupKeys=[currentBackup,...Object.keys(localStorage)
    .filter(key=>key.startsWith(historyPrefix)).sort().reverse()]
    .filter(key=>localStorage.getItem(key)!==null);
  backupSelect.replaceChildren();
  for(const key of backupKeys) {
    const option=document.createElement('option');
    option.value=key;
    let dateLabel='Datum unbekannt';
    try{
      const stamp=JSON.parse(localStorage.getItem(key)).capturedAt;
      if(stamp && !Number.isNaN(Date.parse(stamp)))dateLabel=new Date(stamp).toLocaleString('de-CH');
    }catch{}
    option.textContent=(key===currentBackup?'Letztes Backup: ':'Archiv: ')+dateLabel;
    backupSelect.appendChild(option);
  }
  if(backupKeys.includes(previouslySelected))backupSelect.value=previouslySelected;
  $('btnExportDeviceBackup').disabled=backupKeys.length===0;
  $('btnRestoreDeviceBackup').disabled=!!t.isDraft||backupKeys.length===0;
  $('btnFactory').textContent = t.isDraft ? 'Lokale Vorbereitung zurücksetzen' : 'Werkseinstellungen';
  $('btnResetMacros').textContent = t.isDraft ? 'Lokale Makros leeren' : 'Makros löschen';
}

async function exportConfig() {
  await guard(async () => {
    toast('Gesamte Konfiguration wird gelesen …');
    const n = state.layout.layouts.key_index_max;
    const original = state.profile;
    const profiles = [];
    try {
      for (let p = 0; p < state.config.profileCount; p++) {
        await state.kb.setProfile(p);
        const layers = [];
        for (let l = 0; l < state.config.layerCount; l++) {
          layers.push(await state.kb.readKeys(n, l));
        }
        profiles.push(layers);
      }
    } finally {
      await state.kb.setProfile(original);
    }
    await ensureMacros();

    const backup = {
      app: 'macropad-movil', version: 1,
      device: state.transport.key,
      productName: state.transport.productName,
      keyCount: n,
      profiles,
      profileNames: state.profileNames,
      colors: state.colors,
      light: state.light,
      macros: state.macros,
    };
    const outcome = saveBackupJson(backup, `${state.transport.key}-config.json`);
    toast(outcome === 'native_picker'
      ? 'Speicherort für JSON-Sicherung auswählen'
      : 'JSON-Download angefordert');
  }, 'den Export');
}

async function importConfig(file) {
  await guard(async () => {
    const data=validateImport(JSON.parse(await file.text()), {
      key:state.transport.key,
      keyCount:state.layout.layouts.key_index_max,
      profileCount:state.config.profileCount,
      layerCount:state.config.layerCount
    });
    if(!confirm('Konfiguration vollständig importieren? Vor der ersten Änderung wird der ursprüngliche Gerätezustand gesichert. Bei einem Fehler wird eine Rücksicherung versucht.'))return;
    const current=await state.kb.getConfig();
    await importValidatedConfig(state.kb,data,{
      storage:localStorage,hardwareConfig:current,
      keyCount:state.layout.layouts.key_index_max,
      onProgress:message=>toast(message)
    });
    if(data.profileNames){
      state.profileNames=saveProfileNames(localStorage,state.transport.key,data.profileNames,state.config.profileCount);
    }
    state.config=await state.kb.getConfig();
    state.profile=state.config.profile;
    await reloadKeys();
    state.light=await state.kb.getLight();
    state.macrosLoaded=false;
    state.macroTimingUndo=null;
    renderProfiles();renderBoard();renderLight();renderSettings();
    toast('Konfiguration transaktionsgesichert übertragen und zurückgelesen');
  }, 'den Import');
}

// ------------------------------------------------------------------- arranque

function switchView(name) {
  for (const v of document.querySelectorAll('.view')) {
    v.classList.toggle('hidden', v.id !== 'view-' + name);
  }
  for (const t of document.querySelectorAll('.tab')) {
    t.classList.toggle('active', t.dataset.view === name);
  }
  if (name !== 'macros' && state.recording) toggleRecord();
  if (name === 'settings') renderSettings();
  if (name === 'studio') {
    try {
      if(!studioController) studioController=new StudioController({
        storage:localStorage,
        getConnection:()=>({kb:state.kb,transport:state.transport,config:state.config,layout:state.layout}),
        onMacroDraft:async(slot,events)=>{
          await ensureMacros();
          const proposed=state.macros.map(m=>({...m,events:m.events.map(e=>({...e}))}));
          proposed[slot].events=events.map(e=>({...e}));
          Mac.validateMacroSet(proposed);
          state.macros=proposed;
          state.selectedMacro=slot;
          state.macroTimingUndo=null;
          renderMacros();
        },
        onProfileNamesChanged:names=>{
          state.profileNames=saveProfileNames(localStorage,state.transport.key,names,state.config.profileCount);
          renderProfiles();
        },
        onRefresh:async()=>{
          await reloadKeys();
          state.light=await state.kb.getLight();
          renderBoard();renderLight();renderSettings();
        },
        onToast:(msg,bad)=>toast(msg,bad),
      });
      studioController.render();
    }catch(error){console.error(error);toast('Studio konnte nicht geladen werden: '+error.message,true);}
  }
  if (name === 'macros') {
    $('btnRecord').disabled = true;
    $('btnSaveMacros').disabled = true;
    ensureMacros().then(() => {
      $('btnRecord').disabled = false;
      $('btnSaveMacros').disabled = false;
      updateMacroTimingPreview();
    }).catch(() => {
      $('macroTimePreview').textContent = 'Makrodaten nicht verfügbar';
    });
  }
}

function wire() {
  $('connectBtn').onclick = connect;
  $('btnAnyDevice').onclick = scanAny;
  $('btnUsbDiag').onclick = runDiagnose;
  $('btnPrepare').onclick = openDraft;
  $('btnOpenPreparation').onclick = openDraft;
  $('btnCaptureToDraft').onclick = () => guard(async () => {
    if(!state.transport || state.transport.isDraft)throw new Error('Kein echtes Makropad angeschlossen');
    if(!confirm('Aktuelle Hardwarekonfiguration in die lokale Vorbereitung kopieren? Ein bestehender Entwurf wird separat gesichert. Die Tastenbelegung auf der Hardware wird dabei nicht überschrieben.'))return;
    const cfg=await state.kb.getConfig();
    await captureKeyboardToDraft(state.kb,{
      storage:localStorage,hardwareConfig:cfg,
      keyCount:state.layout.layouts.key_index_max,
      onProgress:msg=>toast(msg)
    });
    renderSettings();
    toast('Hardwarekonfiguration als Arbeitsentwurf übernommen');
  },'das Einlesen der Hardware-Vorlage');
  $('btnTransferDraft').onclick = () => guard(async () => {
    if (!state.transport || state.transport.isDraft) throw new Error('USB-Gerät muss verbunden sein');
    const draft=readDraftSnapshot(localStorage);
    if (!draft) throw new Error('Noch kein lokaler Arbeitsentwurf vorhanden');
    if (!confirm('Arbeitsentwurf auf das echte k6_n1 übertragen? Die aktuellen Einstellungen werden VORHER vollständig lokal gesichert. Tasten, Makros, Farben und Licht können überschrieben werden.')) return;
    const button=$('btnTransferDraft');
    button.disabled=true;
    try {
      const current=await state.kb.getConfig();
      const result=await transferDraftToKeyboard(state.kb,draft,{
        storage:localStorage,hardwareConfig:current,
        keyCount:state.layout.layouts.key_index_max,
        onProgress:message=>toast(message)
      });
      state.profile=current.profile;
      await reloadKeys();
      state.light=await state.kb.getLight();
      state.macrosLoaded=false;
      state.macroTimingUndo=null;
      renderProfiles();renderBoard();renderLight();renderSettings();
      toast('Vorbereitung übertragen und zurückgelesen; Backup gespeichert');
    } finally { button.disabled=false; }
  }, 'die Übertragung des Arbeitsentwurfs');
  $('btnExportDeviceBackup').onclick=()=>guard(async()=>{
    const key=$('deviceBackupSelect').value;
    const json=localStorage.getItem(key);
    if(!json)throw new Error('Kein Hardware-Backup ausgewählt');
    const backup=JSON.parse(json);
    hardwareBackupToDraft(backup);
    const outcome=saveBackupJson(backup,'k6_n1-hardware-backup.json');
    toast(outcome==='native_picker'
      ? 'Speicherort für Hardware-Backup auswählen'
      : 'Hardware-Backup-Download angefordert');
  },'den Hardware-Backup-Export');
  $('btnRestoreDeviceBackup').onclick=()=>guard(async()=>{
    if(!state.transport||state.transport.isDraft)throw new Error('Für die Rücksicherung muss das echte k6_n1 verbunden sein');
    const json=localStorage.getItem($('deviceBackupSelect').value);
    if(!json)throw new Error('Hardware-Backup nicht gefunden');
    const backup=JSON.parse(json);
    hardwareBackupToDraft(backup);
    if(!confirm('Ausgewähltes Hardware-Backup auf das echte k6_n1 zurückspielen? Vorher wird der aktuelle Gerätezustand erneut gesichert. Tasten, Makros, Farben, Licht und Standby werden überschrieben.'))return;
    const button=$('btnRestoreDeviceBackup');
    button.disabled=true;
    try{
      const current=await state.kb.getConfig();
      await restoreDeviceBackupToKeyboard(state.kb,backup,{
        storage:localStorage,hardwareConfig:current,
        keyCount:state.layout.layouts.key_index_max,
        onProgress:msg=>toast(msg)
      });
      state.config=await state.kb.getConfig();
      state.profile=state.config.profile;
      await reloadKeys();
      state.light=await state.kb.getLight();
      state.macrosLoaded=false;
      state.macroTimingUndo=null;
      renderProfiles();renderBoard();renderLight();renderSettings();
      toast('Hardware-Backup vollständig übertragen und zurückgelesen');
    }finally{button.disabled=false;}
  },'die Rücksicherung des Hardware-Backups');
  document.querySelectorAll('.tab').forEach((t) => {
    t.onclick = () => switchView(t.dataset.view);
  });
  document.querySelectorAll('[data-close]').forEach((el) => {
    el.onclick = closeSheet;
  });

  $('btnAssign').onclick = openAssignSheet;
  $('btnDisable').onclick = () => assign({ type: KeyType.DISABLED });
  $('keyColor').onchange = (e) => guard(async () => {
    const rgb = fromHex(e.target.value);
    await state.kb.writeColor(state.selectedKey, rgb);
    state.colors[state.selectedKey] = rgb;
    renderBoard();
    toast('Farbe gespeichert');
  }, 'die Farbänderung');

  $('brightness').oninput = (e) => { $('brightVal').textContent = e.target.value; };
  $('brightness').onchange = (e) => pushLight({ brightness: +e.target.value });
  $('speed').oninput = (e) => { $('speedVal').textContent = e.target.value; };
  $('speed').onchange = (e) => pushLight({ speed: +e.target.value });
  $('direction').onchange = (e) => pushLight({ direction: e.target.checked ? 1 : 0 });
  $('fixedColor').onchange = (e) => {
    $('colorField').classList.toggle('hidden', !e.target.checked);
    pushLight({ color: e.target.checked ? 1 : 0 });
  };
  $('lightColor').onchange = (e) => {
    const { h, s, v } = rgbToHsv(fromHex(e.target.value));
    pushLight({
      h: Math.round((h / 360) * 255),
      s: Math.round(s * 255),
      v: Math.round(v * 255),
    });
  };
  $('btnReadColors').onclick = () => guard(async () => {
    state.colors = await state.kb.readColors(state.layout.layouts.key_index_max);
    renderBoard();
    toast('Farben aktualisiert');
  }, 'das Einlesen der Farben');

  $('btnAddEvent').onclick = openEventSheet;
  $('btnRecord').onclick = toggleRecord;
  for(const shortcut of SHORTCUTS){
    const option=document.createElement('option');
    option.value=shortcut.id;option.textContent=shortcut.label;
    $('macroShortcut').appendChild(option);
  }
  for(let i=0;i<16;i++){
    const option=document.createElement('option');
    option.value=String(i);option.textContent='M'+i;
    $('macroCopyTarget').appendChild(option);
  }
  $('btnMacroEditUndo').onclick=()=>macroEditTravel('undo');
  $('btnMacroEditRedo').onclick=()=>macroEditTravel('redo');
  $('btnMacroValidate').onclick=()=>{
    try{
      Mac.validateMacroSet(state.macros);
      $('macroEditStatus').textContent='Alle 16 Makros gültig – bereit für die geprüfte Speicherung';
    }catch(error){
      $('macroEditStatus').textContent='Ungültiges Makro: '+error.message;
      toast(error.message,true);
    }
  };
  $('btnInsertShortcut').onclick=()=>{
    try{
      const current=state.macros[state.selectedMacro].events;
      const addition=compileShortcut($('macroShortcut').value);
      applyMacroEdit({type:'replace',events:[...current,...addition]});
      $('macroEditStatus').textContent='Shortcut angefügt – erst nach dem Speichern auf dem Gerät';
    }catch(error){toast(error.message,true);}
  };
  $('btnMacroCopy').onclick=()=>{
    const target=Number($('macroCopyTarget').value),source=state.selectedMacro;
    if(target===source)return toast('Anderen Ziel-Slot auswählen',true);
    state.macros[target].events=state.macros[source].events.map(event=>({...event}));
    state.macroEditHistories.delete(target);
    state.selectedMacro=target;
    state.macroTimingUndo=null;
    renderMacros();
    $('macroEditStatus').textContent='M'+source+' → M'+target+' kopiert (nur Entwurf)';
  };
  ['macroTimeMode','macroSpeed','macroStartSpeed','macroEndSpeed',
   'macroUniform','macroPause','macroHold','macroTimeAll',
   'macroPressMs','macroGapMs'].forEach(id => {
    $(id).addEventListener('input',updateMacroTimingPreview);
    $(id).addEventListener('change',updateMacroTimingPreview);
  });
  $('btnApplyMacroTime').onclick = applyMacroTiming;
  $('btnUndoMacroTime').onclick = undoMacroTiming;
  ['macroRepeats','macroRepeatGap'].forEach(id => {
    $(id).addEventListener('input',updateMacroRepeatPreview);
  });
  $('btnRepeatMacro').onclick = repeatSelectedMacro;
  $('btnClearMacro').onclick=()=>applyMacroEdit({type:'clear'});
  $('btnSaveMacros').onclick = () => guard(async () => {
    if (state.recording) throw new Error('Zuerst die Aufzeichnung beenden');
    const result = await saveMacrosVerified(state.kb,state.macros,{
      storage:localStorage,deviceKey:state.transport.key
    });
    state.macroTimingUndo = null;
    renderMacros();
    toast(result === 'unchanged'
      ? 'Keine Änderungen am Makro nötig'
      : 'Makros geschrieben und vollständig zurückgelesen');
  }, 'das Speichern der Makros');

  $('btnSaveProfileNames').onclick = () => guard(async () => {
    const fields = [...document.querySelectorAll('[data-profile-name]')];
    state.profileNames = saveProfileNames(
      localStorage, state.transport.key, fields.map(el => el.value), state.config.profileCount
    );
    renderProfiles();
    renderSettings();
    toast('Profilnamen lokal gespeichert');
  }, 'die Profilnamen');
  $('verifyKeyWrites').onchange = (event) => {
    saveVerifySetting(localStorage, state.transport.key, event.target.checked);
  };
  document.querySelectorAll('[data-light-quick]').forEach(button => {
    button.onclick = () => quickLight(button.dataset.lightQuick);
  });
  $('btnLightRestore').onclick = restoreLight;

  window.addEventListener('macropad-backup-saved', (event) => {
    const {success, message} = event.detail || {};
    toast(message || 'Unbekanntes Speicherergebnis', !success);
  });
  $('btnExport').onclick = exportConfig;
  $('btnImport').onclick = () => $('importFile').click();
  $('importFile').onchange = (e) => {
    if (e.target.files[0]) importConfig(e.target.files[0]);
    e.target.value = '';
  };
  $('sleepTime').oninput = (e) => { $('sleepVal').textContent = e.target.value; };
  $('btnSleep').onclick = () => guard(async () => {
    await state.kb.setAutoSleep(+$('sleepTime').value * 60);
    toast('Standby-Einstellung aktualisiert');
  }, 'die Standby-Einstellung');
  $('btnResetMacros').onclick = () => {
    if (!confirm('Alle Makros auf dem Gerät löschen?')) return;
    guard(async () => {
      const cfg=await state.kb.getConfig();
      await safeResetMacros(state.kb,{
        storage:localStorage,hardwareConfig:cfg,
        keyCount:state.layout.layouts.key_index_max,onProgress:message=>toast(message)
      });
      state.macros = Mac.decodeMacros(await state.kb.readMacroBuffer());
      renderMacros();
      toast('Makros gelöscht');
    }, 'das Löschen der Makros');
  };
  $('btnFactory').onclick = () => {
    if (!confirm('Das Makropad auf Werkseinstellungen zurücksetzen?')) return;
    guard(async () => {
      const cfg=await state.kb.getConfig();
      await safeFactoryReset(state.kb,{
        storage:localStorage,hardwareConfig:cfg,
        keyCount:state.layout.layouts.key_index_max,onProgress:message=>toast(message)
      });
      await reloadKeys();
      state.light = await state.kb.getLight();
      renderBoard(); renderLight();
      renderSettings();
      toast('Reset-Befehl ausgeführt; Gerät lesbar. Hardware-Standardwerte noch nicht einzeln verifiziert. Backup vorhanden.');
    }, 'das Zurücksetzen');
  };

  window.addEventListener('keydown', onRecordKey);
  window.addEventListener('keyup', onRecordKey);
}

async function main() {
  await Cat.loadCatalog('de');
  wire();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch(error => console.warn('Offline-Cache-Registrierung fehlgeschlagen:', error));
  }
  if (START_PREPARE) { await openDraft(); return; }
  if (!checkSupport()) return;
  // Der Vorbereitungsmodus funktioniert ohne USB oder Browser-WebHID.
  // Avisa si el usuario ya autorizo el teclado en una sesion anterior.
  const known = await HID.knownDevices();
  if (known.length) $('deviceSub').textContent = 'Makropad autorisiert: Tippe auf Verbinden';
}

main();
