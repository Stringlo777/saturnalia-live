import assert from 'node:assert/strict';
import test from 'node:test';
import { lanIps } from '../server/net.mjs';

test('QR prefers Wi-Fi and Ethernet ahead of Windows virtual networks in either enumeration order', () => {
  const names = ['vEthernet (WSL)', 'VMware Network Adapter VMnet1', 'Ethernet', 'Wi-Fi'];
  const entries = names.map((name, i) => [name, [{ family: 'IPv4', address: '192.168.1.' + (10+i), internal: false }]]);
  for (const order of [entries, [...entries].reverse()]) {
    const found = lanIps(Object.fromEntries(order));
    assert.deepEqual(found.slice(0, 2).map(i => i.name), ['Wi-Fi', 'Ethernet']);
    assert.equal(found.length, 4);
    assert.ok(found.slice(2).every(i => i.label === 'Red virtual'));
  }
});
