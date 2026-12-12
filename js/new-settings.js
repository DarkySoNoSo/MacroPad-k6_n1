// Device-aware application settings. No undocumented firmware commands.
const MAX_PROFILE_NAME = 24;
const namesKey = (id) => 'macropad:profileNames:' + id;
const verifyKey = (id) => 'macropad:verifyKeys:' + id;

function cleanName(value) {
  return Array.from(String(value ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim())
    .slice(0, MAX_PROFILE_NAME).join('');
}

export function profileLabel(index, names = []) {
  const name = cleanName(names[index]);
  return name ? (index + 1) + ' · ' + name : 'Profil ' + (index + 1);
}

export function loadProfileNames(storage, id, count) {
  const blank = Array(count).fill('');
  try {
    const parsed = JSON.parse(storage.getItem(namesKey(id)));
    if (!Array.isArray(parsed)) return blank;
    return blank.map((_, i) => cleanName(parsed[i]));
  } catch {
    return blank;
  }
}

export function saveProfileNames(storage, id, values, count) {
  const names = Array.from({length: count}, (_, i) => cleanName(values[i]));
  storage.setItem(namesKey(id), JSON.stringify(names));
  return names;
}

export function loadVerifySetting(storage, id) {
  try { return storage.getItem(verifyKey(id)) !== '0'; }
  catch { return true; }
}

export function saveVerifySetting(storage, id, enabled) {
  storage.setItem(verifyKey(id), enabled ? '1' : '0');
}

export function makeLightPreset(current, preset) {
  if (!current || !Number.isInteger(current.mode)) {
    throw new Error('Beleuchtungszustand nicht verfügbar');
  }
  if (preset === 'off') return {...current, mode: 0};
  if (preset === 'dim') return {
    ...current, mode: current.mode === 0 ? 1 : current.mode, brightness: 1
  };
  if (preset === 'bright') return {
    ...current, mode: current.mode === 0 ? 1 : current.mode, brightness: 4
  };
  throw new Error('Unbekannte Beleuchtungsvorlage: ' + preset);
}

export async function applyLightPresetVerified(keyboard, current, preset) {
  const desired = makeLightPreset(current, preset);
  await keyboard.setLight(desired);
  const actual = await keyboard.getLight();
  const match = actual.mode === desired.mode &&
    (preset === 'off' || actual.brightness === desired.brightness);
  if (!match) throw new Error('Rückleseprüfung fehlgeschlagen: Beleuchtung');
  return actual;
}

export async function writeKeyVerified(keyboard, index, layer, assignment, keyCount) {
  await keyboard.writeKey(index, layer, assignment);
  const all = await keyboard.readKeys(keyCount, layer);
  const actual = all[index];
  const fields = ['type','code1','code2','code3'];
  const matches = actual && fields.every((field) =>
    Number(actual[field] ?? 0) === Number(assignment[field] ?? 0)
  );
  if (!matches) throw new Error('Rückleseprüfung fehlgeschlagen: Taste ' + (index + 1));
  return all;
}
