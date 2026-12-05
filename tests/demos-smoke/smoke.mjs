// Smoke test of the built site (`npm run build` first) under `vite preview`.
//   NODE_PATH=$HOME/repos/tools/playwright/node_modules node tests/demos-smoke/smoke.mjs
// Loads the SPA routes, /demos and every synced /demos/<id>/ page in headless
// Chromium. Fails on page errors, console errors, failed requests and HTTP
// errors. Google Fonts and shine.univrs.io may be absent (offline runs).
// SMOKE_BASE_URL=<url> checks a deployed site instead of vite preview.
// SMOKE_SHOTS=<dir> writes a full-page screenshot per route; SMOKE_SCHEME=light
// switches the preferred colour scheme (default dark, the site's default soul).
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import { mkdirSync, readFileSync } from 'node:fs';
import { preview } from 'vite';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright'); // resolved via NODE_PATH

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const shots = process.env.SMOKE_SHOTS ? resolve(process.env.SMOKE_SHOTS) : null;
if (shots) mkdirSync(shots, { recursive: true });

const OPTIONAL_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com', 'shine.univrs.io'];
const optional = (url) => OPTIONAL_HOSTS.some((h) => url.includes(`//${h}/`));

const index = JSON.parse(readFileSync(join(root, 'public/demos/_index.json'), 'utf8'));
const demoIds = index.demos.map((d) => d.id);

// SMOKE_BASE_URL checks a deployed site (e.g. a Pages preview) instead.
const server = process.env.SMOKE_BASE_URL
  ? null
  : await preview({ root, logLevel: 'error', preview: { port: 0, host: '127.0.0.1' } });
const base = process.env.SMOKE_BASE_URL ?? server.resolvedUrls.local[0];
const browser = await chromium.launch();
let failures = 0;
const fail = (msg) => { failures++; console.log(`FAIL ${msg}`); };

/** Loads `path`, runs `assert(page)`, collects errors. */
async function visit(path, { settle = 1500, assert } = {}) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, colorScheme: process.env.SMOKE_SCHEME === 'light' ? 'light' : 'dark' });
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const loc = m.location()?.url ?? '';
    // A blocked optional font/logo logs a console error naming its URL.
    if (optional(loc) || OPTIONAL_HOSTS.some((h) => m.text().includes(h))) return;
    errors.push(`console.error: ${m.text()}`);
  });
  page.on('requestfailed', (r) => {
    if (!optional(r.url())) errors.push(`requestfailed: ${r.url()} ${r.failure()?.errorText ?? ''}`);
  });
  page.on('response', (r) => {
    if (r.status() >= 400 && !optional(r.url())) errors.push(`HTTP ${r.status()}: ${r.url()}`);
  });
  try {
    const res = await page.goto(new URL(path, base).href, { waitUntil: 'load', timeout: 30000 });
    if (!res || res.status() >= 400) errors.push(`HTTP ${res?.status()} for ${path}`);
    await page.waitForTimeout(settle);
    if (assert) await assert(page);
    if (shots) {
      const name = path === '/' ? 'root' : path.replace(/^\/|\/$/g, '').replace(/\//g, '_');
      await page.screenshot({ path: join(shots, `${name}.png`), fullPage: true });
    }
  } catch (e) {
    errors.push(`${e.message.split('\n')[0]}`);
  } finally {
    await page.close();
  }
  if (errors.length) fail(`${path}\n     ${[...new Set(errors)].join('\n     ')}`);
  else console.log(`ok   ${path}`);
}

const spa = async (page) => {
  if (!(await page.$('#root > *'))) throw new Error('SPA did not render');
};

try {
  await visit('/', { assert: spa });
  await visit('/editor', { assert: spa });
  await visit('/learn', { assert: spa });
  await visit('/demos/game-of-life', { settle: 2500, assert: spa });

  await visit('/demos', {
    settle: 2500,
    assert: async (page) => {
      await spa(page);
      const html = await page.content();
      for (const id of demoIds) {
        if (!html.includes(`href="/demos/${id}/"`)) throw new Error(`/demos has no card linking /demos/${id}/`);
      }
      if (!html.includes('href="/demos/game-of-life"')) throw new Error('/demos has no Game of Life card');
      const badges = await page.$$eval('main a span.uppercase', (s) => s.map((x) => x.textContent?.trim()));
      if (badges.includes('fail')) throw new Error('a demo badge reads fail');
      if (badges.includes('...')) throw new Error('a demo badge never resolved');
    },
  });

  for (const id of demoIds) {
    await visit(`/demos/${id}/`, {
      settle: 4000,
      assert: async (page) => {
        // Static demo page, not the SPA fallback (route collision guard).
        if (await page.$('#root')) throw new Error('served the SPA instead of the static demo page');
        const bad = await page.$$eval('.badge.bad', (b) => b.map((x) => `${x.id || x.className}: ${x.textContent}`));
        if (bad.length) throw new Error(`failing badges: ${bad.join(', ')}`);
        if (id === 'cube') {
          const tick = Number(await page.textContent('#tick'));
          if (!(tick > 30)) throw new Error(`cube is not ticking (tick=${tick})`);
          console.log(`     cube tick ${tick}, backend: ${(await page.textContent('#backend-info'))?.trim()}`);
        }
      },
    });
  }
} finally {
  await browser.close();
  if (server) await new Promise((r) => server.httpServer.close(r));
}

if (failures) {
  console.log(`\n${failures} page(s) failed`);
  process.exit(1);
}
console.log('\nall pages ok');
