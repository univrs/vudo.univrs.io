// The browser compiler builds DOL worlds that `use` worlds/lib exactly as
// the dol CLI does: compile_world with public/wasm/dol-lib.json gives the
// bytes `dol compile --deny-fallback` wrote at the same dol rev.
//   node --test tests/dol-world/compile-world.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadDolWasm } from '../dol-examples/dol-wasm-node.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const here = (f) => join(root, 'tests/dol-world/fixtures', f);
const dol = await loadDolWasm(root);
const lib = JSON.parse(readFileSync(join(root, 'public/wasm/dol-lib.json'), 'utf8')).files;
const info = JSON.parse(readFileSync(join(root, 'public/wasm/build-info.json'), 'utf8'));
const expected = JSON.parse(readFileSync(here('expected.json'), 'utf8'));
const sha = (b) => createHash('sha256').update(b).digest('hex');

test('the fixtures were recorded at the pinned dol rev', () => {
  assert.equal(expected.dol_rev, info.dol_rev, 'dol was bumped: re-record tests/dol-world/fixtures (see expected.json note)');
});

for (const [file, want] of Object.entries(expected.worlds)) {
  test(`${file}: same bytes as the dol CLI`, () => {
    const r = dol.compile_world(file, readFileSync(join(root, want.path), 'utf8'), lib);
    assert.equal(r.success, true, r.error ?? '');
    assert.deepEqual(r.fallbacks, [], 'dol compile --deny-fallback would refuse it');
    const bytes = Uint8Array.from(r.bytecode);
    assert.equal(bytes.length, want.bytes);
    assert.equal(sha(bytes), want.sha256);
  });
}

test('the same world compiles to the same bytes every time', () => {
  const src = readFileSync(join(root, expected.worlds['principle_two.dol'].path), 'utf8');
  const a = sha(Uint8Array.from(dol.compile_world('principle_two.dol', src, lib).bytecode));
  for (let i = 0; i < 5; i++) {
    assert.equal(sha(Uint8Array.from(dol.compile_world('principle_two.dol', src, lib).bytecode)), a);
  }
});

test('a use the library cannot resolve names the file and the module', () => {
  const src = 'use music.nowhere.{ x }\n\nfun main() -> i64 { return 0 }\n';
  const r = dol.compile_world('mine.dol', src, lib);
  assert.equal(r.success, false);
  assert.match(r.error, /mine\.dol/);
  assert.match(r.error, /music[./]nowhere/);
});

test('without the library a world that uses it does not compile', () => {
  const r = dol.compile_world('principle_two.dol', readFileSync(join(root, expected.worlds['principle_two.dol'].path), 'utf8'), {});
  assert.equal(r.success, false);
});

test('a world with no use compiles with an empty library', () => {
  const r = dol.compile_world('plain.dol', 'pub fun answer() -> i64 { return 42 }\n', {});
  assert.equal(r.success, true, r.error ?? '');
  assert.equal(new Uint8Array(r.bytecode.slice(0, 4)).join(','), '0,97,115,109');
});
