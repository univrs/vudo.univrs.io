// Every DOL example on vudo.univrs.io is real DOL (decision 2026-12-23):
// nothing in it looks like a check that the compiler then ignores.
//   npm run test:dol-examples
// - Every `rule` holds at least one `holds { }` check (DOL 0.9 compiles each
//   rule to an export `dol_rule.<name>`); rules.test.mjs runs them. A rule
//   without one checks nothing, and `constraint` is gone.
// - No prose statements (`x has y`, `x is y`, `x derives from y`,
//   `x requires y` inside a gen or trait, `x never y`, `x matches y`,
//   `emits`, `each`/`all`): they compile to nothing.
// Sources: src/dol-examples, public/**/*.dol except public/demos/ (synced
// from univrs-vudo), and DOL in template strings under src/.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

const dolFiles = [
  ...walk(join(root, 'src/dol-examples')),
  ...walk(join(root, 'public')).filter((p) => !relative(root, p).startsWith('public/demos/')),
].filter((p) => p.endsWith('.dol'));

const DECL = /^\s*(pub\s+)?(gen|trait|rule|constraint|system|evo|module|fun)\s+[\w.]+[^\n]*\{/m;
// DOL inside template strings in the site's code; the editor's grammar file is not an example.
const inline = walk(join(root, 'src'))
  .filter((p) => /\.(tsx?|mjs)$/.test(p) && !p.endsWith('dol-language.ts'))
  .flatMap((p) => [...readFileSync(p, 'utf8').matchAll(/`((?:[^`\\]|\\.)*)`/g)]
    .filter((m) => DECL.test(m[1]))
    .map((m) => ({ where: relative(root, p), text: m[1] })));

const sources = [
  ...dolFiles.map((p) => ({ where: relative(root, p), text: readFileSync(p, 'utf8') })),
  ...inline,
];

/** Lines of the sources that match `re`, outside comments and docs blocks. */
function hits(re) {
  return sources.flatMap(({ where, text }) => {
    let inDocs = 0;
    return text.split('\n').flatMap((line, i) => {
      if (/^\s*docs\s*\{/.test(line) && !/\}\s*$/.test(line)) { inDocs = 1; return []; }
      if (inDocs) { if (/^\s*\}\s*$/.test(line)) inDocs = 0; return []; }
      const code = line.replace(/\/\/.*$/, '');
      return re.test(code) ? [`${where}:${i + 1}: ${line.trim()}`] : [];
    });
  });
}

test('there are DOL sources to check', () => {
  assert.ok(dolFiles.length >= 13, `${dolFiles.length} .dol files`);
});

test('every rule on the site has a holds check, and no constraint is left', () => {
  assert.deepEqual(hits(/(^|[\s{])constraint\s+[\w.]+\s*\{/), []);
  const bare = sources.flatMap(({ where, text }) =>
    [...text.matchAll(/(^|\n)\s*(pub\s+)?rule\s+([\w.]+)[^{]*\{([^{}]*(\{[^{}]*\}[^{}]*)*)\}/g)]
      .filter((m) => !/\bholds\s*\{/.test(m[4]))
      .map((m) => `${where}: rule ${m[3]}`));
  assert.deepEqual(bare, []);
});

test('no DOL on the site uses prose statements that compile to nothing', () => {
  const prose = /^\s*((adds|deprecates)\s+)?((each|all|forall)\s+\w+\s+)?[A-Za-z_][\w.]*\s+(has|is|derives\s+from|never|matches|emits)\s+[A-Za-z_][\w.]*\s*\}?\s*$/;
  assert.deepEqual(hits(prose), []);
});

test('no DOL on the site uses `requires` inside a gen or trait', () => {
  // `requires name >= version` in a system header is a real dependency.
  assert.deepEqual(hits(/^\s*[A-Za-z_][\w.]*\s+requires\s+[A-Za-z_][\w.]*\s*$/), []);
});
