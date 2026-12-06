// Every DOL example the site shows or serves compiles with the committed
// browser build (public/wasm/dol_wasm*), exactly as the playground does:
//   npm run test:dol-examples
// Sources: src/dol-examples/*.dol (imported by the playground, editor and
// learn pages via `?raw`) and public/**/*.dol except public/demos/ (synced
// from univrs-vudo, checked by its own runners).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadDolWasm } from './dol-wasm-node.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const dol = await loadDolWasm(root);

function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

const siteExamples = walk(join(root, 'src/dol-examples')).filter((p) => p.endsWith('.dol'));
const publicDol = walk(join(root, 'public'))
  .filter((p) => p.endsWith('.dol') && !relative(root, p).startsWith('public/demos/'));

// Declarations whose docs/exegesis block is mandatory.
const DOCUMENTED = new Set(['Gene', 'Trait', 'Constraint', 'System', 'Evolution']);

function compileOk(file) {
  const source = readFileSync(file, 'utf8');
  const res = dol.compile_dol(source);
  const where = relative(root, file);
  assert.equal(res.success, true, `${where}: ${res.errors.map((e) => `${e.line}:${e.column} ${e.message}`).join('; ')}`);
  assert.ok(res.ast.length > 0, `${where}: no declarations`);
  for (const node of res.ast) {
    if (DOCUMENTED.has(node.type)) assert.ok(node.exegesis.trim(), `${where}: ${node.type} ${node.name} has no docs`);
  }
  return { source, res };
}

test('there are DOL examples to check', () => {
  assert.ok(siteExamples.length >= 9, `src/dol-examples has ${siteExamples.length} .dol files`);
});

for (const file of siteExamples) {
  test(`compiles: ${relative(root, file)}`, () => {
    const { source, res } = compileOk(file);
    // The playground lowers pure functions to WASM and runs them.
    if (res.ast.some((n) => n.type === 'Function' && n.purity === 'pure')) {
      const wasm = dol.compile_to_wasm(source);
      assert.equal(wasm.success, true, `${relative(root, file)}: ${wasm.error}`);
      assert.ok(WebAssembly.validate(new Uint8Array(wasm.bytecode)), 'emitted module does not validate');
    }
  });
}

for (const file of publicDol) {
  test(`parses: ${relative(root, file)}`, () => { compileOk(file); });
}

// Negative oracle: no DOL snippet hides inline in a component where this test
// cannot see it. DOL examples live in src/dol-examples/*.dol.
test('no inline DOL declarations in src/**/*.ts(x)', () => {
  const decl = /^\s*(pub\s+)?(gen|gene|rule|constraint|trait|system|evo|evolves)\s+[A-Za-z_][\w.]*\b[^\n]*\{\s*$/m;
  const offenders = walk(join(root, 'src'))
    .filter((p) => /\.(tsx?|jsx?)$/.test(p))
    .filter((p) => {
      const src = readFileSync(p, 'utf8');
      // Only look inside template literals (code samples), not TS syntax.
      return [...src.matchAll(/`([^`]*)`/g)].some((m) => decl.test(m[1]));
    })
    .map((p) => relative(root, p));
  assert.deepEqual(offenders, []);
});
