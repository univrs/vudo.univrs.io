// On-screen keys for worlds whose acts are key presses, so /play works on a
// phone. A pad is keyed by the package name; each button names the DOM
// KeyboardEvent.code a keyboard would send, and the page turns it into the
// same USB HID usage the shared host's browser IO uses (_shared/browser-io.js
// HID). A tap is one key_down then one key_up, as from a keyboard: the world
// sees exactly what a key press gives it, and replay is unchanged.

/** @type {Record<string, {label: string, code: string}[][]>} */
export const KEYPADS = {
  // The Orrery Choir (Principle 2's second room). The button list matches
  // the room's own page in univrs-vudo demos/orrery-choir.
  orrery_choir: [
    [
      { label: 'Calmer', code: 'ArrowDown' },
      { label: 'Excite', code: 'ArrowUp' },
      { label: 'Trouble', code: 'ArrowLeft' },
      { label: 'Settle', code: 'ArrowRight' },
      { label: 'Form A/B', code: 'KeyN' },
      { label: 'Still', code: 'Space' },
      { label: 'Heart', code: 'KeyH' },
    ],
    [
      { label: '+ Bass', code: 'Digit1' },
      { label: '+ Pads', code: 'Digit2' },
      { label: '+ Melody', code: 'Digit3' },
      { label: '+ Pulse', code: 'Digit4' },
      { label: '− Bass', code: 'Digit5' },
      { label: '− Pads', code: 'Digit6' },
      { label: '− Melody', code: 'Digit7' },
      { label: '− Pulse', code: 'Digit8' },
    ],
  ],
};

/**
 * The pad for a package, with each button's HID usage resolved, or null.
 * @param {string} name package name from the signed manifest
 * @param {Record<string, number>} hid DOM code -> HID usage (browser-io HID)
 */
export function keypadFor(name, hid) {
  const rows = KEYPADS[name];
  if (!rows) return null;
  return rows.map((row) =>
    row.map(({ label, code }) => {
      const usage = hid[code];
      if (!usage) throw new Error(`keypad ${name}: ${code} has no HID usage`);
      return { label, code, usage };
    }),
  );
}
