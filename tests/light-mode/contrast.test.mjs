// Light-mode legibility oracle (shared Univrs light palette, derived from Oxide's RFD light theme).
// Reads the light-theme variable block straight from the stylesheet and checks WCAG contrast.
// Run: node --test tests/light-mode/contrast.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const CSS_FILE = 'src/index.css';
const LIGHT_SELECTOR = /\n\.light\s*{([^}]*)}/;
// Backgrounds text sits on, and the minimum contrast each text color must reach on all of them.
const BACKGROUNDS = ["--bg-primary", "--bg-surface"];
const TEXT = {"--text-primary": 18.0, "--text-secondary": 12.0, "--text-muted": 7.0, "--glow-green": 7.0, "--glow-purple": 7.0, "--glow-gold": 7.0};

const css = readFileSync(join(root, CSS_FILE), 'utf8');
const block = css.match(LIGHT_SELECTOR);
const vars = block
  ? Object.fromEntries([...block[1].replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]))
  : {};

function luminance(color) {
  const hex = color.match(/^#([0-9a-f]{6})$/i);
  assert.ok(hex, `${color} must be an opaque #rrggbb so its contrast is what we measure`);
  const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const [r, g, b] = [0, 2, 4].map((i) => lin(parseInt(hex[1].slice(i, i + 2), 16) / 255));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

test('light theme block exists', () => assert.ok(block, `no light theme block matching ${LIGHT_SELECTOR} in ${CSS_FILE}`));

test('light theme: every text color meets its contrast minimum on every background', () => {
  for (const bg of BACKGROUNDS) {
    assert.ok(vars[bg], `${bg} missing from light block`);
    for (const [fg, min] of Object.entries(TEXT)) {
      assert.ok(vars[fg], `${fg} missing from light block`);
      const ratio = contrast(vars[fg], vars[bg]);
      assert.ok(ratio >= min, `${fg} ${vars[fg]} on ${bg} ${vars[bg]} is ${ratio.toFixed(2)}:1, needs ${min}:1`);
    }
  }
});
