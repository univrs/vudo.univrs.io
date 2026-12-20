// Light and dark oracle for the migrated sites. Run: node --test tests/theme.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import vm from 'node:vm';

const CONFIG = { css: 'public/nexus-theme.css', js: 'public/nexus-theme.js', pages: ['index.html', 'public/about.html'], skip: [], sources: ['src', 'public/about.html'] };
const root = new URL('../../', import.meta.url);
const read = (f) => readFileSync(new URL(f, root), 'utf8');
const css = read(CONFIG.css), js = read(CONFIG.js);

const tokens = (sel) => Object.fromEntries([...css.slice(css.indexOf(sel + ' {')).split('}')[0].matchAll(/--nx-([a-z-]+): (#[0-9A-F]{6})/g)].map((m) => [m[1], m[2]]));
const themes = { light: tokens(':root'), dark: tokens(':root[data-theme="dark"]') };
const lum = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)).reduce((s, x, i) => s + x * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

test('both themes define the same tokens, on ivory and on brand navy', () => {
  assert.deepEqual(Object.keys(themes.dark), Object.keys(themes.light));
  assert.equal(themes.light.ground, '#F8F7F2');
  assert.equal(themes.dark.ground, '#0B1F44');
});

for (const [name, t] of Object.entries(themes)) test(`${name}: text reads on the ground and on panels`, () => {
  for (const bg of ['ground', 'panel']) for (const fg of ['ink', 'tint', 'slate', 'accent', 'ok', 'warn', 'err', 'blue', 'violet', 'plum', 'teal'])
    assert.ok(contrast(t[fg], t[bg]) >= 4.5, `${fg} on ${bg}: ${contrast(t[fg], t[bg]).toFixed(2)}`);
});

// run the script against a tiny fake page
function page({ systemDark = false, saved = null, storage = true } = {}) {
  const attrs = {}, store = new Map(saved ? [['theme', saved]] : []), on = {};
  const system = { matches: systemDark, addEventListener: (_, f) => { on.system = f; } };
  const document = {
    currentScript: { hasAttribute: () => false }, documentElement: { getAttribute: (k) => attrs[k] ?? null, setAttribute: (k, v) => { attrs[k] = v; } },
    querySelector: () => null, addEventListener: (k, f) => { on[k] = f; }, dispatchEvent() {},
  };
  const window = { matchMedia: () => system, addEventListener: (k, f) => { on[k] = f; } };
  const localStorage = { getItem: (k) => { if (!storage) throw Error('blocked'); return store.get(k) ?? null; }, setItem: (k, v) => { if (!storage) throw Error('blocked'); store.set(k, v); } };
  vm.runInNewContext(js, { window, document, localStorage, CustomEvent: class {} });
  return { theme: () => attrs['data-theme'], store, system, on, click: () => on.click({ target: { closest: () => true } }) };
}

test('follows the system until the visitor picks, then keeps the pick', () => {
  assert.equal(page().theme(), 'light');
  const p = page({ systemDark: true });
  assert.equal(p.theme(), 'dark');
  p.system.matches = false; p.on.system(); assert.equal(p.theme(), 'light');
  p.click(); assert.equal(p.theme(), 'dark'); assert.equal(p.store.get('theme'), 'dark');
  p.on.system(); assert.equal(p.theme(), 'dark');
  assert.equal(page({ systemDark: true, saved: 'light' }).theme(), 'light');
});

test('still toggles when storage is blocked', () => { const p = page({ storage: false }); p.click(); assert.equal(p.theme(), 'dark'); });

test('every page loads the theme before first paint', () => {
  for (const f of execFileSync('git', ['ls-files', ...CONFIG.pages], { cwd: root, encoding: 'utf8' }).trim().split('\n').filter((f) => !CONFIG.skip.includes(f))) {
    const head = read(f).split(/<\/head>|<body/)[0];
    assert.match(head, /<script src="[^"]*nexus-theme\.js[^"]*"(?: data-auto(?:="")?)?><\/script>/, f);
    assert.match(head, /nexus-theme\.css/, f);
  }
});

test('headers are opaque and reveals never hide text', () => {
  const files = execFileSync('git', ['ls-files', ...CONFIG.sources], { cwd: root, encoding: 'utf8' }).trim().split('\n').filter((f) => /\.(css|html|tsx|jsx|astro)$/.test(f));
  assert.ok(files.length > 3);
  for (const f of files) {
    const s = read(f);
    assert.doesNotMatch(s, /\.(?:nav|top|header)[\w.-]*\s*\{[^}]*backdrop-filter/, f);
    assert.doesNotMatch(s, /(?:\.reveal|\.movement|\.stagger-children > \*|\.animate-fade-up)\s*\{[^}]*opacity:\s*0\s*[;}]/, f);
    assert.doesNotMatch(s, /@keyframes (?:fade-?up|fadeInUp|scaleIn|slideIn\w+)\s*\{\s*(?:from|0%)\s*\{[^}]*opacity:\s*0\s*[;}]/i, f);
    assert.doesNotMatch(s, /initial=\{\{(?![^}]*pathLength)[^}]*opacity: 0\b[^}]*\}\}(?![\s\S]{0,160}exit=)/, f); // popups (with exit=) may fade
    assert.doesNotMatch(s, /hidden: \{[^}]*opacity: 0\b/, f);
  }
});
