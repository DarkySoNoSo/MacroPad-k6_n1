// Transporte alternativo para la aplicacion Android.
//
// Cuando la pagina corre dentro de la carcasa nativa existe `window.AndroidHid`,
// un puente que habla USB con la API de Android. Eso funciona aunque el sistema
// este usando el teclado, que es justo donde WebHID de Chrome para Android
// todavia no llega.
//
// Las llamadas al puente son sincronas, pero cada transferencia dura pocos
// milisegundos, asi que no se nota. Los datos viajan en hexadecimal.

import { REPORT_SIZE } from './hid.js';
import { loadFilters } from './hid.js';

export function androidShell() {
  return typeof window !== 'undefined' && typeof window.AndroidHid !== 'undefined';
}

const hex = (bytes) =>
  Array.from(bytes).map((b) => (b & 0xff).toString(16).padStart(2, '0')).join('');

function unhex(text) {
  const out = new Uint8Array(text.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(text.substr(i * 2, 2), 16);
  }
  return out;
}

export function listDevices() {
  try {
    return JSON.parse(window.AndroidHid.devices());
  } catch {
    return [];
  }
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** Pide el permiso de Android y espera a que el usuario conteste. */
export async function ensurePermission(device, onWaiting) {
  if (device.hasPermission) return true;
  window.AndroidHid.requestPermission(device.id);
  if (onWaiting) onWaiting();
  for (let i = 0; i < 60; i++) {
    await wait(500);
    const again = listDevices().find((d) => d.id === device.id);
    if (!again) return false;
    if (again.hasPermission) return true;
  }
  return false;
}

// Formas de mover un reporte por USB. Cual funciona depende del teclado y del
// telefono, asi que se prueban todas y se recuerda la que conteste.
// Android 17 / SM-A356B: UsbRequest.requestWait stuerzt nativ ab.
// Bis zur Klaerung ausschliesslich synchrone Transferwege benutzen.
export const STRATEGIES = [
  { id: 3, name: 'Bulk + Bulk', needsOut: true },
  { id: 4, name: 'Steuerbefehl + Bulk', needsOut: false },
];

export class AndroidTransport {
  constructor(device, interfaceIndex, strategy = 1) {
    this.device = device;
    this.interfaceIndex = interfaceIndex;
    this.strategy = strategy;
    this.vendorId = device.vendorId;
    this.productId = device.productId;
    this.productName = device.name || '';
    this.queue = Promise.resolve();
    this.lightHandlers = [];
  }

  get key() {
    const h = (n) => n.toString(16).padStart(4, '0');
    return `${h(this.vendorId)}_${h(this.productId)}`;
  }

  async open() {
    const err = window.AndroidHid.open(
      this.device.id, this.interfaceIndex, this.strategy
    );
    if (err) throw new Error(err.replace(/^ERR:/, ''));
    return this;
  }

  async close() {
    window.AndroidHid.close();
  }

  onLight(fn) { this.lightHandlers.push(fn); }

  _enqueue(task) {
    const run = this.queue.then(task, task);
    this.queue = run.catch(() => {});
    return run;
  }

  _frameHex(cmd, payload) {
    const out = new Uint8Array(REPORT_SIZE);
    out[0] = cmd & 0xff;
    for (let i = 0; i < payload.length && i + 1 < REPORT_SIZE; i++) {
      out[i + 1] = payload[i] & 0xff;
    }
    return hex(out);
  }

  send(cmd, payload = [], timeout = 1200) {
    return this._enqueue(async () => {
      const reply = window.AndroidHid.transfer(this._frameHex(cmd, payload), timeout);
      if (reply.startsWith('ERR:')) throw new Error(reply.slice(4));
      if (!reply) throw new Error('Das Makropad antwortet nicht');
      // Devuelve el control al navegador para que la Schnittstelle siga viva.
      await wait(0);
      return unhex(reply);
    });
  }

  write(cmd, payload = []) {
    return this._enqueue(async () => {
      const err = window.AndroidHid.write(this._frameHex(cmd, payload));
      if (err) throw new Error(err.replace(/^ERR:/, ''));
    });
  }

  pause(ms) {
    return this._enqueue(() => wait(ms));
  }
}

/**
 * Elige Schnittstelle por prueba: le pregunta la configuracion y se queda con la
 * primera que contesta algo con sentido. Estos teclados exponen varias
 * interfaces HID y solo una entiende el protocolo.
 */
export function isConfigResponse(reply) {
  return reply?.length >= 5 && (reply[0] === 0xaa || reply[0] === 6) && reply[1] === 5;
}

async function probe(device, onStep) {
  const candidates = [...device.interfaces].sort((a, b) => {
    // La Schnittstelle de configuracion no es la del teclado de arranque y suele
    // mover paquetes de 64 bytes.
    const score = (i) => (i.subclass === 0 ? 0 : 1) + (i.packetSize === 64 ? 0 : 2);
    return score(a) - score(b);
  });

  // Si ninguna contesta con la cabecera esperada, vale cualquiera que conteste
  // algo: el firmware puede enmarcar la respuesta de otra forma.
  let fallback = null;

  for (const iface of candidates) {
    for (const s of STRATEGIES) {
      if (s.needsOut && !iface.hasOut) continue;
      if (onStep) onStep(iface, s);
      const transport = new AndroidTransport(device, iface.index, s.id);
      try {
        await transport.open();
        const reply = await transport.send(6, [5], 1500);
        console.info('MP_PROBE', iface.index, s.id, reply.length, Array.from(reply.slice(0, 8)).join(','));
        if (isConfigResponse(reply)) return transport;
        if (reply.some((b) => b !== 0) && !fallback) {
          fallback = { index: iface.index, strategy: s.id };
        }
        await transport.close();
      } catch (err) {
        console.info('MP_PROBE_ERROR', iface.index, s.id, err.message);
        try { await transport.close(); } catch { /* USB-Verbindung bereits geschlossen */ }
      }
    }
  }

  if (fallback) {
    const transport = new AndroidTransport(device, fallback.index, fallback.strategy);
    await transport.open();
    return transport;
  }
  return null;
}

/**
 * Prueba a fondo: recorre todas las interfaces y, en cada una, escucha antes
 * de escribir. El usuario debe estar pulsando teclas mientras corre.
 */
export function deepTest(listenMs = 2500) {
  const devices = listDevices();
  if (!devices.length) return { error: 'Android erkennt kein USB-HID-Gerät' };
  const device = devices[0];
  if (!device.hasPermission) {
    window.AndroidHid.requestPermission(device.id);
    return { error: 'USB-Berechtigung fehlt. Bestätige sie und wiederhole den Test.' };
  }
  try {
    return { device, report: JSON.parse(window.AndroidHid.deepTest(device.id, '0605', listenMs)) };
  } catch (err) {
    return { error: err.message };
  }
}

/**
 * Informe completo: descriptores sobre una conexion limpia y despues los
 * intentos de dialogo con la Schnittstelle propietaria. No toca las interfaces del
 * teclado, porque apartarlas a la fuerza puede tumbar la conexion entera.
 */
export function diagnose() {
  const devices = listDevices();
  if (!devices.length) return { error: 'Android erkennt kein USB-HID-Gerät' };
  const out = [];
  for (const device of devices) {
    if (!device.hasPermission) {
      window.AndroidHid.requestPermission(device.id);
      out.push({ device, report: { error: 'USB-Berechtigung fehlt. Bestätige sie und starte die Diagnose erneut.' } });
      continue;
    }
    let report;
    let threads;
    try {
      threads = JSON.parse(window.AndroidHid.threadTest(device.id));
    } catch (err) {
      threads = { error: err.message };
    }
    try {
      report = JSON.parse(window.AndroidHid.diagnose(device.id, '0605', 1500));
    } catch (err) {
      report = { error: err.message };
    }
    out.push({ device, report, threads });
  }
  return out;
}

// Algunos telefonos gamer interceptan teclados y ratones USB para mapearlos a
// controles en pantalla. Cuando lo hacen, el sistema entrega un dispositivo
// abierto pero no deja pasar ninguna transferencia.
const BLOCKED =
  'Android blockiert die USB-Kommunikation mit diesem Makropad.<br><br>' +
  'Möglicherweise belegt eine Gaming-Software die Tastatureingaben ' +
  'und Mausanschlüsse. Auf RedMagic heisst diese Funktion <b>Gravity X</b>.<br><br>' +
  '<ol class="steps tight">' +
  '<li>Schliesse mit <b>X</b> die eingeblendete Gerätekarte, falls vorhanden.</li>' +
  '<li>Suche die zugehörigen Einstellungen unter <b>Ajustes</b> oder in einer Gaming-App und ' +
  'deaktiviere dort die automatische Zuordnung von Eingabegeräten.</li>' +
  '<li>Wenn dies nicht hilft, öffne <b>Ajustes, Aplicaciones</b>, zeige auch ' +
  'System-Apps an und deaktiviere die betreffende App gegebenenfalls.</li>' +
  '<li>Trenne das Makropad, verbinde es erneut und wiederhole den Test.</li>' +
  '</ol>' +
  'Ein zwischengeschalteter USB-Hub kann in manchen Fällen helfen, da ' +
  'Gaming-Software manchmal nur direkt angeschlossene Geräte übernimmt.';

/**
 * Busca el teclado, pide permiso y devuelve un transporte listo.
 * `report` recibe mensajes para mostrar en pantalla.
 */
export async function connectAndroid(report = () => {}) {
  const filters = await loadFilters();
  const devices = listDevices();
  if (!devices.length) {
    throw new Error(
      'Android erkennt kein USB-Gerät mit HID-Schnittstelle. Prüfe das Kabel ' +
      'und den OTG-Adapter.'
    );
  }

  const isKnown = (d) =>
    filters.some((f) => f.vendorId === d.vendorId && f.productId === d.productId);
  const ordered = [...devices].sort((a, b) => Number(isKnown(b)) - Number(isKnown(a)));
  const errors = [];

  // Aqui habia una comprobacion previa basada en una transferencia de control.
  // Se quito: hay teclados que rechazan el control y hablan perfectamente por
  // sus endpoints, asi que aquello abortaba la conexion antes de intentar lo
  // que de verdad importa.

  for (const device of ordered) {
    const label = `${device.name} (${device.vendorId.toString(16)}:${device.productId.toString(16)})`;
    report(`Prüfe ${label}...`);
    const granted = await ensurePermission(device, () =>
      report(`Bestätige die Android-USB-Berechtigung für ${label}.`)
    );
    if (!granted) {
      errors.push(`${label}: Berechtigung verweigert`);
      continue;
    }
    const transport = await probe(device, (iface, s) =>
      report(`${label}: Schnittstelle ${iface.index}, ${s.name}...`)
    );
    if (transport) return transport;
    errors.push(`${label}: Keine Schnittstelle antwortet`);
  }
  try { window.AndroidHid.close(); } catch { /* ya cerrado */ }
  throw new Error(
    errors.join('. ') +
    '.<br><br>Tippe auf <b>USB-Diagnose</b> und betätige die Makropad-Tasten ' +
    'während des Tests. So lässt sich prüfen, ob Daten ankommen.'
  );
}
