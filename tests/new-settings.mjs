import assert from 'node:assert/strict';
import {
  profileLabel, loadProfileNames, saveProfileNames,
  makeLightPreset, applyLightPresetVerified, writeKeyVerified,
  loadVerifySetting, saveVerifySetting
} from '../js/new-settings.js';

const values = new Map();
const storage = {
  getItem: (key) => values.has(key) ? values.get(key) : null,
  setItem: (key, value) => values.set(key, value)
};
const deviceId = '36ae_246f';
assert.deepEqual(loadProfileNames(storage, deviceId, 6), Array(6).fill(''));
assert.equal(profileLabel(2, []), 'Profil 3');
const names = saveProfileNames(storage, deviceId, [' Arbeit ', 'Gaming', '<img src=x onerror=alert(1)>'], 6);
assert.equal(names[0], 'Arbeit');
assert.equal(names[2].length <= 24, true);
assert.equal(profileLabel(0, names), '1 · Arbeit');
assert.deepEqual(loadProfileNames(storage, deviceId, 6), names);
values.set('macropad:profileNames:36ae_246f', '{"invalid":true}');
assert.deepEqual(loadProfileNames(storage, deviceId, 6), Array(6).fill(''));
assert.equal(loadVerifySetting(storage, deviceId), true);
saveVerifySetting(storage, deviceId, false);
assert.equal(loadVerifySetting(storage, deviceId), false);
saveVerifySetting(storage, deviceId, true);
assert.equal(loadVerifySetting(storage, deviceId), true);

const current = Object.freeze({
  type:1, mode:5, brightness:4, speed:3, direction:1, color:1,
  singleColorIndex:255, h:89, s:255, v:255
});
assert.deepEqual(makeLightPreset(current, 'off'), {...current, mode:0});
assert.deepEqual(makeLightPreset(current, 'dim'), {...current, brightness:1});
assert.deepEqual(makeLightPreset(current, 'bright'), {...current, brightness:4});
assert.deepEqual(makeLightPreset({...current, mode:0}, 'dim'), {...current, mode:1, brightness:1});
assert.throws(() => makeLightPreset(current, 'flashing-unsupported'), /Unbekannt/);
const calls=[];
const lightBridge={
  async setLight(next) {calls.push(['write', next]);},
  async getLight() {calls.push(['read']); return {...current, brightness:1};}
};
assert.equal((await applyLightPresetVerified(lightBridge,current,'dim')).brightness,1);
assert.deepEqual(calls.map(x=>x[0]), ['write','read']);
await assert.rejects(
  applyLightPresetVerified({async setLight(){}, async getLight(){return current}},current,'dim'),
  /Rückleseprüfung/
);

const desired={type:32,code1:1,code2:6,code3:0};
const keyCalls=[];
const keyboard={
  async writeKey(i,layer,a){keyCalls.push(['write',i,layer,a]);},
  async readKeys(n,layer){keyCalls.push(['read',n,layer]);return [desired];}
};
assert.deepEqual((await writeKeyVerified(keyboard,0,0,desired,1))[0],desired);
assert.deepEqual(keyCalls.map(c=>c[0]),['write','read']);
await assert.rejects(
  writeKeyVerified({async writeKey(){},async readKeys(){return [{...desired,code2:9}]}},0,0,desired,1),
  /Rückleseprüfung/
);
console.log('PASS: settings labels, storage, LED presets, and verified key writes');
