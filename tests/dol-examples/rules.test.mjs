// Every rule the site shows runs (DOL >= 0.9): each `rule name { holds { } }`
// compiles to an export `dol_rule.<name>`, and the playground calls it after
// main(), as a world calls it after a tick.
//   npm run test:dol-examples
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadDolWasm } from './dol-wasm-node.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const dol = await loadDolWasm(root);
const dir = join(root, 'src/dol-examples');

/** Compiles `source`, runs main() if there is one, then every rule check. */
function rules(source) {
  const out = dol.compile_to_wasm(source);
  assert.equal(out.success, true, out.error);
  const mod = new WebAssembly.Module(new Uint8Array(out.bytecode));
  const imports = {};
  for (const i of WebAssembly.Module.imports(mod)) {
    (imports[i.module] ??= {})[i.name] = i.kind === 'function' ? () => 0 : new WebAssembly.Memory({ initial: 1 });
  }
  const { exports } = new WebAssembly.Instance(mod, imports);
  if (typeof exports.main === 'function') exports.main();
  return Object.fromEntries(
    Object.keys(exports).filter((n) => n.startsWith('dol_rule.')).map((n) => [n.slice(9), exports[n]()]),
  );
}

const withRules = readdirSync(dir).filter((f) => f.endsWith('.dol') && /^\s*rule\s/m.test(readFileSync(join(dir, f), 'utf8')));

test('the playground shows at least one rule', () => {
  assert.ok(withRules.includes('playground-rule.dol'), withRules.join(', '));
});

for (const f of withRules) {
  test(`every rule in ${f} compiles to a check that holds after main()`, () => {
    const got = rules(readFileSync(join(dir, f), 'utf8'));
    assert.ok(Object.keys(got).length > 0, 'no dol_rule export');
    for (const [name, ok] of Object.entries(got)) assert.equal(ok, 1, `rule ${name} is broken`);
  });
}

test('a broken rule reports 0: the playground rule fails when main() overshoots', () => {
  const source = readFileSync(join(dir, 'playground-rule.dol'), 'utf8');
  const broken = source.replace('    n + 1', '    n + 20');
  assert.notEqual(broken, source);
  assert.deepEqual(rules(broken), { 'counter.in_range': 0 });
});
