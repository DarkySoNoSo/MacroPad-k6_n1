import assert from 'node:assert/strict';
import { Keyboard } from '../js/protocol.js';

const raw = 'aa0a0b000001000504030101ff59ffff'.padEnd(128, '0');
let writePayload;
const keyboard = new Keyboard({
  async send(cmd, payload) {
    assert.equal(cmd, 6);
    if (payload[0] === 10) return Uint8Array.from(Buffer.from(raw, 'hex'));
    if (payload[0] === 11) {
      writePayload = payload;
      return Uint8Array.from(Buffer.from('aa0b010000'.padEnd(128, '0'), 'hex'));
    }
    throw new Error('Unexpected protocol command: ' + payload[0]);
  }
});
const config = await keyboard.getLight();
assert.equal(config.mode, 5);
assert.equal(config.singleColorIndex, 255);
await keyboard.setLight(config);
assert.deepEqual(writePayload, [11, 11, 0, 0, 1, 0, 5, 4, 3, 1, 1, 255, 89, 255, 255]);
console.log('PASS: setLight preserves all eleven original config bytes');
