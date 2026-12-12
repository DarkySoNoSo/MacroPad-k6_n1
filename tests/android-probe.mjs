import assert from 'node:assert/strict';
import { isConfigResponse } from '../js/android.js';
import { Keyboard } from '../js/protocol.js';

const observed = 'aa050e000001006d24640000016401060001'.padEnd(128, '0');
const hardwareReply = Uint8Array.from(Buffer.from(observed, 'hex'));
assert.equal(isConfigResponse(hardwareReply), true, '36AE:246F hardware reply must be accepted');
assert.equal(isConfigResponse(Uint8Array.from([0x06, 0x05, 0x0e, 0, 0])), true, 'legacy header');
assert.equal(isConfigResponse(Uint8Array.from([0xaa, 0xfa, 0x0e, 0, 0])), false, 'lighting notification');
assert.equal(isConfigResponse(Uint8Array.from([0xaa, 0x07, 0x0e, 0, 0])), false, 'wrong command');
assert.equal(isConfigResponse(Uint8Array.from([0xaa, 0x05])), false, 'truncated header');

const keyboard = new Keyboard({
  productName: 'k6_n1',
  key: '36ae_246f',
  async send(cmd, payload) {
    assert.equal(cmd, 6);
    assert.deepEqual(payload, [5]);
    return hardwareReply;
  }
});
const config = await keyboard.getConfig();
assert.equal(config.version, 1);
assert.equal(config.pid, 0x246d);
assert.equal(config.firmware, 100);
assert.equal(config.battery, 100);
assert.equal(config.profileCount, 6);
assert.equal(config.layerCount, 1);
console.log('PASS: 36AE:246F response acceptance and configuration decoding');
