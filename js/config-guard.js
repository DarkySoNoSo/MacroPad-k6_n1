// Validate a complete backup before the first hardware write.
const byte = n => Number.isInteger(n) && n >= 0 && n <= 255;
const keyFields = ['type', 'code1', 'code2', 'code3'];
const lightFields = [
  'type','mode','brightness','speed','direction','color','singleColorIndex','h','s','v'
];

export function validateImport(data, target) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('Ungültige Importdatei');
  }
  if (data.app !== 'macropad-movil' || data.version !== 1) {
    throw new Error('Ungültiges Importformat');
  }
  if (data.device !== target.key) throw new Error('Gerät stimmt nicht überein');
  if (!Number.isInteger(data.keyCount) || data.keyCount !== target.keyCount) {
    throw new Error('Tastenanzahl stimmt nicht überein');
  }
  if (!Array.isArray(data.profiles) || data.profiles.length !== target.profileCount) {
    throw new Error('Profilanzahl stimmt nicht überein');
  }
  for (const layers of data.profiles) {
    if (!Array.isArray(layers) || layers.length !== target.layerCount) {
      throw new Error('Profil-Ebenen stimmen nicht überein');
    }
    for (const keys of layers) {
      if (!Array.isArray(keys) || keys.length !== target.keyCount) {
        throw new Error('Tastenbelegung unvollständig');
      }
      for (const key of keys) {
        if (!key || keyFields.some(f=>!byte(key[f]))) {
          throw new Error('Ungültige Tastenbelegung');
        }
      }
    }
  }
  if (data.colors != null) {
    if (!Array.isArray(data.colors) || data.colors.length !== target.keyCount ||
      data.colors.some(rgb=>!Array.isArray(rgb) || rgb.length!==3 || rgb.some(n=>!byte(n)))) {
      throw new Error('Ungültige Tastenfarben');
    }
  }
  if (data.light != null &&
    (!data.light || lightFields.some(f=>!byte(data.light[f])))) {
    throw new Error('Ungültige Beleuchtungseinstellungen');
  }
  if (data.macros != null) {
    if (!Array.isArray(data.macros) || data.macros.length !== 16) {
      throw new Error('Makroanzahl stimmt nicht überein');
    }
    let count = 0;
    for (const macro of data.macros) {
      if (!macro || !Array.isArray(macro.events)) {
        throw new Error('Ungültiges Makro');
      }
      for (const ev of macro.events) {
        if (!ev || ![1,2,3,4].includes(ev.type) || !byte(ev.code) ||
          !Number.isInteger(ev.delay) || ev.delay < 0 || ev.delay > 65535 ||
          ![1,2].includes(ev.action)) {
          throw new Error('Ungültiges Makroereignis');
        }
        count += 1;
      }
    }
    if (count * 4 > 4032) throw new Error('Makros überschreiten die Kapazität');
  }
  if (data.profileNames !== undefined &&
    (!Array.isArray(data.profileNames) || data.profileNames.length > target.profileCount ||
      data.profileNames.some(name=>typeof name !== 'string'))) {
    throw new Error('Ungültige Profilnamen');
  }
  return data;
}
