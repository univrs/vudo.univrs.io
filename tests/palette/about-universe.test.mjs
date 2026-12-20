// The About page alone carries the 3D network of nodes and edges, in theme colours, still under reduced motion.
// Run: node --test tests/palette/about-universe.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const root = new URL('../../public/', import.meta.url);
const about = readFileSync(new URL('about.html', root), 'utf8');
const code = about.slice(about.indexOf('/* universe:start */'), about.indexOf('/* universe:end */'));

test('the 3D network is on the About page only, hidden from screen readers', () => {
  assert.match(about, /<canvas id="universe" aria-hidden="true">/);
  assert.match(about, /#universe\{[^}]*pointer-events:none/);
  for (const f of readdirSync(root).filter((f) => f.endsWith('.html') && f !== 'about.html'))
    assert.doesNotMatch(readFileSync(new URL(f, root), 'utf8'), /id="universe"/, f);
});

test('it draws only in theme colours and redraws when the theme changes', () => {
  assert.ok(code.length > 1000);
  assert.deepEqual([...new Set(code.match(/--nx-[a-z-]+/g))].sort(), ['--nx-champagne-rgb', '--nx-ink-rgb', '--nx-tint-rgb']);
  assert.doesNotMatch(code, /#[0-9a-f]{6}|rgba\(\d/i);
  assert.match(code, /addEventListener\('nx-theme'/);
});

test('reduced motion draws one still frame', () => assert.match(code, /if\s*\(!reduce\) requestAnimationFrame\(frame\)/));
