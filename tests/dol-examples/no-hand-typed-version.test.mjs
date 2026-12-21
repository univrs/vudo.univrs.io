// DOL version numbers on the site come from public/wasm/build-info.json,
// which packages/dol-wasm/build.sh writes from the dol crate it built. They
// are never typed by hand, so a new dol release needs no text edits:
//   node --test tests/dol-examples/no-hand-typed-version.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const pinned = JSON.parse(readFileSync(join(root, 'public/wasm/build-info.json'), 'utf8')).dol_version;

const files = (dir, exts) =>
  readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return files(p, exts);
    return exts.some((e) => name.endsWith(e)) ? [p] : [];
  });

const sources = [
  ...files(join(root, 'src'), ['.ts', '.tsx', '.dol']),
  ...['build.rs', 'build.sh', 'src/lib.rs'].map((f) => join(root, 'packages/dol-wasm', f)),
];

const hits = (pattern, allow = () => false) =>
  sources.flatMap((f) =>
    readFileSync(f, 'utf8')
      .split('\n')
      .map((line, i) => [line, i + 1])
      .filter(([line]) => pattern.test(line) && !allow(line))
      .map(([line, n]) => `${relative(root, f)}:${n}: ${line.trim()}`),
  );

test(`no source types the pinned dol version (${pinned})`, () => {
  const escaped = pinned.replaceAll('.', '\\.');
  assert.deepEqual(hits(new RegExp(`(^|[^0-9.])${escaped}([^0-9]|$)`)), []);
});

test('no page or script claims "DOL x.y.z" except dated or historical notes', () => {
  // Allowed: a dated record ("checked 2026-12-07"), and history such as
  // "since 0.8.3", ">= 0.8.2" or "built with dol 0.8.2".
  const allow = (line) => /checked \d{4}-\d{2}-\d{2}|since |>= ?\d|built with|dol 0\.8\.2/.test(line);
  assert.deepEqual(hits(/\b(DOL|dol)(\s|<\/?code>)+\d+\.\d+\.\d+/, allow), []);
});
