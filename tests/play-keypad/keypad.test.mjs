// The /play on-screen keys send what the room's own page sends: every button
// resolves through the shared host's HID table to the usage the world reads.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HID } from '../../public/demos/_shared/browser-io.js';
import { KEYPADS, keypadFor } from '../../src/lib/play/keypads.js';

// The Orrery Choir's buttons, label -> HID usage, as the room's page lists
// them (univrs-vudo demos/orrery-choir).
const ORRERY_CHOIR = [
  ['Calmer', 0x51], ['Excite', 0x52], ['Trouble', 0x50], ['Settle', 0x4f],
  ['Form A/B', 0x11], ['Still', 0x2c], ['Heart', 0x0b],
  ['+ Bass', 0x1e], ['+ Pads', 0x1f], ['+ Melody', 0x20], ['+ Pulse', 0x21],
  ['− Bass', 0x22], ['− Pads', 0x23], ['− Melody', 0x24], ['− Pulse', 0x25],
];

test('the Orrery Choir pad sends the room page’s key codes', () => {
  const pad = keypadFor('orrery_choir', HID);
  assert.deepEqual(pad.flat().map((b) => [b.label, b.usage]), ORRERY_CHOIR);
});

test('every pad button names a key the keyboard path also sends', () => {
  for (const name of Object.keys(KEYPADS)) {
    const usages = keypadFor(name, HID).flat().map((b) => b.usage);
    assert.equal(new Set(usages).size, usages.length, `${name}: two buttons share a key`);
  }
});

test('a package with no pad gets none, and an unknown code is refused', () => {
  assert.equal(keypadFor('cube', HID), null);
  assert.throws(() => keypadFor('orrery_choir', {}), /has no HID usage/);
});
