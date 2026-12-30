// The /play editor grants a world compiled in the browser exactly what its
// dol.capabilities.v1 section declares, as the VUDO VM does.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadDolWasm } from '../dol-examples/dol-wasm-node.mjs';
import { capabilityName, customSection, dolCapabilities } from '../../src/lib/play/dol-capabilities.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const dol = await loadDolWasm(root);
const lib = JSON.parse(readFileSync(join(root, 'public/wasm/dol-lib.json'), 'utf8')).files;
const build = (file) => {
  const paths = JSON.parse(readFileSync(join(root, 'tests/dol-world/fixtures/expected.json'), 'utf8')).worlds;
  const r = dol.compile_world(file, readFileSync(join(root, paths[file].path), 'utf8'), lib);
  assert.equal(r.success, true, r.error ?? '');
  return Uint8Array.from(r.bytecode);
};

test('the checklist declares its families in a dol.capabilities.v1 section', () => {
  const caps = dolCapabilities(build('checklist.dol'));
  assert.ok(Array.isArray(caps) && caps.length > 0, String(caps));
  assert.ok(caps.every((c) => /^world\.[a-z]+\.v1$/.test(c)), caps.join(','));
  assert.deepEqual([...caps].sort(), caps, 'sorted, as the section requires');
});

test('a world without a permit clause carries no section', () => {
  assert.equal(dolCapabilities(build('principle_two.dol')), null);
});

test('a section that is not the expected CBOR map is refused', () => {
  // A minimal module: header + one custom section holding the CBOR uint 7.
  const name = new TextEncoder().encode('dol.capabilities.v1');
  const body = [name.length, ...name, 0x07];
  const wasm = Uint8Array.from([0, 0x61, 0x73, 0x6d, 1, 0, 0, 0, 0, body.length, ...body]);
  assert.deepEqual([...customSection(wasm, 'dol.capabilities.v1')], [0x07]);
  assert.throws(() => dolCapabilities(wasm), /host_caps/);
});

test('family names map to manifest capability names', () => {
  assert.equal(capabilityName('world.time.v1'), 'world_time');
  assert.equal(capabilityName('world.sound.v1'), 'world_sound');
});
