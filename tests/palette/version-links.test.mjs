// Browsers keep CSS and JS for hours, so the built pages must link to them by content: change the file, and the address changes.
// Run: node --test tests/palette/version-links.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { versionLinks } from '../../scripts/version-links.mjs';

function build(css, soul) {
  const dir = mkdtempSync(join(tmpdir(), 'vudo-links-'));
  try {
    mkdirSync(join(dir, 'demos/_shared'), { recursive: true }); mkdirSync(join(dir, 'demos/a'));
    const put = (f, s) => writeFileSync(join(dir, f), s);
    put('theme.css', css); put('demos/_shared/soul.js', soul); put('demos/_shared/sha256.js', '');
    put('demos/a/page.js', "import { s } from '../_shared/soul.js';\nimport { h } from '../_shared/sha256.js';\n");
    put('demos/a/index.html', '<link rel="stylesheet" href="/theme.css">\n<script type="module" src="./page.js"></script>\n<script src="/assets/index-AbC.js"></script>\n<link href="https://x.org/a.css">');
    versionLinks(dir);
    return { html: readFileSync(join(dir, 'demos/a/index.html'), 'utf8'), page: readFileSync(join(dir, 'demos/a/page.js'), 'utf8') };
  } finally { rmSync(dir, { recursive: true }); }
}
const version = (s, file) => s.match(new RegExp(`${file.replace('.', '\\.')}\\?v=([0-9a-f]{8})`))?.[1];

test('a changed file gets a new address, all the way up to the page', () => {
  const a = build('a{}', '1'), b = build('b{}', '1'), c = build('a{}', '2');
  assert.ok(version(a.html, 'theme.css'));
  assert.notEqual(version(a.html, 'theme.css'), version(b.html, 'theme.css'));
  assert.equal(version(a.html, 'page.js'), version(b.html, 'page.js'));
  assert.notEqual(version(a.page, 'soul.js'), version(c.page, 'soul.js'));
  assert.notEqual(version(a.html, 'page.js'), version(c.html, 'page.js'));
});

test('hashed bundles, other sites and shared engine modules keep their addresses', () => {
  const { html, page } = build('a{}', '1');
  assert.match(html, /"\/assets\/index-AbC\.js"/);
  assert.match(html, /"https:\/\/x\.org\/a\.css"/);
  assert.match(page, /'\.\.\/_shared\/sha256\.js'/); // two addresses would load the module twice
});
