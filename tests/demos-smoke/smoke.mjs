// Smoke test of the built site (`npm run build` first) under `vite preview`.
//   NODE_PATH=$HOME/repos/tools/playwright/node_modules node tests/demos-smoke/smoke.mjs
// Loads the SPA routes, /demos and every synced /demos/<id>/ page in headless
// Chromium. Fails on page errors, console errors, failed requests and HTTP
// errors. Google Fonts and shine.univrs.io may be absent (offline runs).
// SMOKE_BASE_URL=<url> checks a deployed site instead of vite preview.
// SMOKE_SHOTS=<dir> writes a full-page screenshot per route; SMOKE_SCHEME=light
// switches the preferred colour scheme (default dark, the site's default soul).
// /play (RFC 0004 D4c) runs against a local mock node (mock-nexus.mjs) serving
// Rust-generated signed packages, never against nexus.univrs.io.
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import { mkdirSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { preview } from 'vite';
import { startMockNexus, MISSING_HASH, RATE_LIMITED_HASH } from './mock-nexus.mjs';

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
// The /play verifier's unit oracle (Rust-generated fixtures) gates the
// browser checks: a verifier that accepts tampered packages fails here.
// The committed DOL browser build must be the recorded dol release, and every
// DOL example the site shows must compile with it.
for (const [name, args] of [
  ['play verifier unit tests (tests/play-verify)', ['--test', join(root, 'tests/play-verify/verify.test.mjs')]],
  ['DOL browser build (scripts/check-dol-wasm.mjs)', [join(root, 'scripts/check-dol-wasm.mjs')]],
  ['DOL examples compile (tests/dol-examples)', ['--test', join(root, 'tests/dol-examples/compile.test.mjs')]],
  ['DOL worlds compile as the dol CLI does (tests/dol-world)', ['--test', join(root, 'tests/dol-world/compile-world.test.mjs'), join(root, 'tests/dol-world/capabilities.test.mjs')]],
]) {
  try {
    execFileSync(process.execPath, args, { stdio: ['ignore', 'pipe', 'inherit'] });
    console.log(`ok   ${name}`);
  } catch (e) {
    console.log(e.stdout?.toString() ?? '');
    console.log(`FAIL ${name}`);
    process.exit(1);
  }
}

const browser = await chromium.launch();
const mock = await startMockNexus();
let failures = 0;
const fail = (msg) => { failures++; console.log(`FAIL ${msg}`); };

/**
 * Loads `path`, runs `assert(page)`, collects errors. `expectHttp` lists
 * status codes a deliberate error-state check expects (their responses and
 * the browser's "Failed to load resource" console line are not failures).
 */
async function visit(path, { settle = 1500, assert, expectHttp = [] } = {}) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, colorScheme: process.env.SMOKE_SCHEME === 'light' ? 'light' : 'dark' });
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const loc = m.location()?.url ?? '';
    // A blocked optional font/logo logs a console error naming its URL.
    if (optional(loc) || OPTIONAL_HOSTS.some((h) => m.text().includes(h))) return;
    if (expectHttp.some((c) => m.text().includes(`status of ${c}`))) return;
    errors.push(`console.error: ${m.text()}`);
  });
  page.on('requestfailed', (r) => {
    if (!optional(r.url())) errors.push(`requestfailed: ${r.url()} ${r.failure()?.errorText ?? ''}`);
  });
  page.on('response', (r) => {
    if (r.status() >= 400 && !optional(r.url()) && !expectHttp.includes(r.status())) errors.push(`HTTP ${r.status()}: ${r.url()}`);
  });
  try {
    const res = await page.goto(new URL(path, base).href, { waitUntil: 'load', timeout: 30000 });
    if (!res || res.status() >= 400) errors.push(`HTTP ${res?.status()} for ${path}`);
    await page.waitForTimeout(settle);
    if (assert) await assert(page);
    if (shots) {
      const name = path === '/' ? 'root' : path.split('?')[0].replace(/^\/|\/$/g, '').replace(/\//g, '_').replace(/[^\w.@-]/g, '_').slice(0, 120);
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

// The compiler label names the DOL version the loaded wasm reports, which
// build.rs takes from the dol package in Cargo.lock (dol is pinned by git rev).
const dolPin = readFileSync(join(root, 'packages/dol-wasm/Cargo.lock'), 'utf8')
  .split('[[package]]').find((p) => /^name = "dol"$/m.test(p))?.match(/^version = "([^"]+)"/m)?.[1];
if (!dolPin) throw new Error('packages/dol-wasm/Cargo.lock has no dol package');
const dolLabel = async (page) => {
  await spa(page);
  const want = `DOL ${dolPin} (browser build)`;
  await page.waitForFunction((w) => document.querySelector('[data-testid="dol-compiler-label"]')?.textContent?.trim() === w, want, { timeout: 15000 })
    .catch(async () => { throw new Error(`compiler label is "${await page.textContent('[data-testid="dol-compiler-label"]').catch(() => null)}", want "${want}"`); });
};

try {
  await visit('/', { assert: dolLabel });
  await visit('/editor', { assert: dolLabel });
  await visit('/learn', {
    assert: async (page) => {
      await spa(page);
      if (!(await page.$('a[href="/learn/spirit-architecture"]'))) throw new Error('/learn has no Spirit Architecture link');
      if ((await page.content()).includes('Coming Soon')) throw new Error('/learn still shows a Coming Soon card');
    },
  });
  // Spirit Architecture: every tab renders; links point at the real player and mesh.
  await visit('/learn/spirit-architecture', {
    assert: async (page) => {
      await spa(page);
      const tabs = await page.$$('[data-testid="spirit-tab"]');
      if (tabs.length !== 7) throw new Error(`expected 7 tabs, found ${tabs.length}`);
      let html = '';
      for (const tab of tabs) {
        await tab.click();
        if (!(await page.$('[data-testid="spirit-section"] h2'))) throw new Error(`tab "${await tab.textContent()}" rendered no section`);
        html += await page.content();
      }
      for (const want of ['href="/play/c0e6d2699ca2e4a9b4cc8c2c69e895bac2ae20e0d9b6fb577b53fc9d61f3fa93"', 'vudo publish', 'imagine.univrs.io', 'Not yet']) {
        if (!html.includes(want)) throw new Error(`/learn/spirit-architecture is missing ${want}`);
      }
      // RFC 0005 0.1.3: Phase 1b (email change, recovery addresses, account deletion) is live.
      if (/account deletion are not built yet/.test(html)) throw new Error('/learn/spirit-architecture still says Phase 1b is not built');
    },
  });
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
      if (!html.includes('href="/play"')) throw new Error('/demos has no "Play a published Spirit" link');
      // The principle rooms: played from nexus through /play, never as static
      // /demos/principle-* pages, each with its DOL source at a pinned commit.
      const ROOM_AUTHOR = '126a7b4e7c4594d3d50068dabf8448e53b7c2076ba6dd114fcd06892ea0b948c';
      for (const [room, dol] of [['principle_zero', 'zero_change.dol'], ['principle_one', 'one_principe_lorenz.dol']]) {
        if (!html.includes(`href="/play/${ROOM_AUTHOR}/${room}@0.1.0"`)) throw new Error(`/demos has no card playing ${room} from nexus`);
        if (!html.includes(`href="https://github.com/univrs/dol/blob/9163e40c7d5009de71cb2762ccfbd9d6eb7599e5/examples/${dol}"`)) throw new Error(`/demos has no Read the DOL link for ${room}`);
      }
      if (!html.includes(`href="/play/${ROOM_AUTHOR}/orrery_choir@0.1.0"`)) throw new Error('/demos has no card playing orrery_choir from nexus');
      if (!html.includes('href="https://github.com/univrs/dol/blob/821ac81a/worlds/apps/orrery_choir.dol"')) throw new Error('/demos has no Read the DOL link for orrery_choir');
      if (!html.includes(`href="/play/${ROOM_AUTHOR}/principle_two@0.1.0"`)) throw new Error('/demos has no card playing principle_two from nexus');
      if (!html.includes('href="https://github.com/univrs/dol/blob/15d66c48/worlds/apps/principle_two.dol"')) throw new Error('/demos has no Read the DOL link for principle_two');
      if (/href="\/demos\/(principle-|orrery-choir)/.test(html)) throw new Error('/demos links a static principle page');
      if ((await page.$$('[data-testid="demo-source"]')).length !== 4) throw new Error('expected 4 Read the DOL links');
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

  await playChecks();

  // /play/editor: compile the example in the browser and play it. The bytes
  // must be the dol CLI's at the pinned rev (tests/dol-world/fixtures), the
  // grant the checklist's own permit clause, and the world must tick; a
  // source that does not compile shows its error, and nothing plays.
  const want = JSON.parse(readFileSync(join(root, 'tests/dol-world/fixtures/expected.json'), 'utf8')).worlds['checklist.dol'];
  await visit('/play/editor', {
    settle: 500,
    assert: async (page) => {
      await page.click('[data-testid="editor-compile"]');
      const ok = await page.waitForSelector('[data-testid="editor-ok"]', { timeout: 30000 });
      const sha = await ok.getAttribute('data-sha256');
      if (sha !== want.sha256) throw new Error(`browser compile gave ${sha}, the dol CLI ${want.sha256}`);
      const text = (await ok.textContent()) ?? '';
      if (!/grants world_input, world_render, world_time \(from its permit clause/.test(text)) throw new Error(`unexpected grant: ${text}`);
      const tick = async () => Number(((await page.textContent('[data-testid="play-tick"]', { timeout: 15000 })) ?? '').replace(/\D/g, ''));
      await page.waitForSelector('[data-testid="play-tick"], [data-testid="player-error"]', { timeout: 15000 });
      if (await page.$('[data-testid="player-error"]')) throw new Error(`player error: ${await page.textContent('[data-testid="player-error"]')}`);
      const t1 = await tick();
      await page.waitForTimeout(1200);
      const t2 = await tick();
      if (!(t2 > t1)) throw new Error(`the compiled world is not ticking (${t1} -> ${t2})`);
      console.log(`     /play/editor: checklist ${sha.slice(0, 12)}… (= dol CLI), tick ${t2}`);

      await page.fill('[data-testid="editor-source"]', 'use ui.nowhere.{ x }\n\nfun main() -> i64 { return 0 }\n');
      await page.click('[data-testid="editor-compile"]');
      await page.waitForSelector('[data-testid="editor-error"]', { timeout: 15000 });
      if (await page.$('[data-testid="editor-ok"]')) throw new Error('a failed compile still shows a world');
      if (await page.$('[data-testid="play-tick"]')) throw new Error('a failed compile still plays the previous world');
    },
  });
  await visit('/play', {
    settle: 500,
    assert: async (page) => {
      if (!(await page.$('[data-testid="play-editor-link"][href="/play/editor"]'))) throw new Error('/play does not link the editor');
    },
  });
} finally {
  await browser.close();
  await mock?.close();
  if (server) await new Promise((r) => server.httpServer.close(r));
}

if (failures) {
  console.log(`\n${failures} page(s) failed`);
  process.exit(1);
}
console.log('\nall pages ok');

/** /play against the mock node: verify, play, golden, and the refusal / error states. */
async function playChecks() {
  const q = `?node=${encodeURIComponent(mock.url)}`;
  const golden = readFileSync(join(root, 'public/demos/cube/vendor/script_state_hash.hex'), 'utf8').trim();
  const badge = (page) => page.getAttribute('[data-testid="play-badge"]', 'data-verified', { timeout: 15000 });
  const checks = (page) => page.$$eval('[data-check]', (l) => l.map((x) => `${x.getAttribute('data-check')}=${x.getAttribute('data-ok')}`));

  /** A verified world Spirit that plays, ticks and reaches the cube golden. */
  const plays = (name) => async (page) => {
    await spa(page);
    if ((await badge(page)) !== 'true') throw new Error(`badge is not verified: ${await checks(page)}`);
    const c = await checks(page);
    if (c.some((x) => x.endsWith('=false'))) throw new Error(`failed checks: ${c}`);
    const conf = await page.waitForSelector('[data-testid="play-conformance"][data-match]:not([data-match=""])', { timeout: 30000 });
    const text = await conf.textContent();
    if ((await conf.getAttribute('data-match')) !== 'true') throw new Error(`conformance mismatch: ${text}`);
    if (!text.includes(`${golden} @ tick 634`)) throw new Error(`conformance did not reach the golden ${golden} @ 634: ${text}`);
    const t1 = Number((await page.textContent('[data-testid="play-tick"]')).replace(/\D/g, ''));
    await page.waitForTimeout(1200);
    const t2 = Number((await page.textContent('[data-testid="play-tick"]')).replace(/\D/g, ''));
    if (!(t2 > t1 && t2 > 30)) throw new Error(`not ticking (${t1} -> ${t2})`);
    const hash = await page.textContent('[data-testid="play-hash"]');
    if (!/^[0-9a-f]{64}$/.test(hash)) throw new Error(`no live state hash: ${hash}`);
    if (await page.$('[data-testid="player-error"]')) throw new Error(await page.textContent('[data-testid="player-error"]'));
    console.log(`     ${name}: verified (${c.length} checks), tick ${t2}, backend ${await page.textContent('[data-testid="play-backend"]')}, golden ${golden.slice(0, 8)}… @ 634`);
  };
  /**
   * A principle room (univrs/vudo#55): verified, and it keeps ticking. Its
   * commit loop calls host_rule_check for every dol_rule.* export, so a
   * shared host without it fails to link and shows a player error.
   */
  const roomPlays = (name) => async (page) => {
    await spa(page);
    if ((await badge(page)) !== 'true') throw new Error(`badge is not verified: ${await checks(page)}`);
    const c = await checks(page);
    if (c.some((x) => x.endsWith('=false'))) throw new Error(`failed checks: ${c}`);
    const tick = async () => Number(((await page.textContent('[data-testid="play-tick"]', { timeout: 15000 })) ?? '').replace(/\D/g, ''));
    await page.waitForSelector('[data-testid="play-tick"], [data-testid="player-error"]', { timeout: 15000 });
    if (await page.$('[data-testid="player-error"]')) throw new Error(await page.textContent('[data-testid="player-error"]'));
    const t1 = await tick();
    await page.waitForTimeout(1500);
    const t2 = await tick();
    if (!(t2 > t1 && t2 > 30)) throw new Error(`not ticking (${t1} -> ${t2})`);
    if (await page.$('[data-testid="player-error"]')) throw new Error(await page.textContent('[data-testid="player-error"]'));
    const hash = await page.textContent('[data-testid="play-hash"]');
    if (!/^[0-9a-f]{64}$/.test(hash)) throw new Error(`no live state hash: ${hash}`);
    console.log(`     ${name}: verified (${c.length} checks), tick ${t2}, backend ${await page.textContent('[data-testid="play-backend"]')}`);
  };
  const refused = (why) => async (page) => {
    await spa(page);
    const v = await badge(page);
    if (why === 'unverified' && v !== 'false') throw new Error('a tampered package shows as verified');
    if (why === 'not-world' && v !== 'true') throw new Error(`the legacy package should verify: ${await checks(page)}`);
    if (!(await page.$('[data-testid="play-refused"]'))) throw new Error('package was not refused');
    if (await page.$('canvas[aria-label="Spirit render surface"]')) throw new Error('a refused package got a player');
    console.log(`     refused (${why}): ${(await checks(page)).filter((x) => x.endsWith('=false')).join(', ')}`);
  };
  const errorState = (kind) => async (page) => {
    await spa(page);
    await page.waitForSelector(`[data-testid="play-error-${kind}"]`, { timeout: 10000 });
  };

  await visit(`/play/${mock.world.package_sha256}${q}`, { settle: 500, assert: plays('by hash') });
  const before = mock.counts.resolve;
  await visit(`/play/${mock.world.name}${q}`, {
    settle: 500,
    assert: async (page) => {
      await plays('by name')(page);
      await page.reload({ waitUntil: 'load' });
      if ((await badge(page)) !== 'true') throw new Error('not verified after reload');
      if (mock.counts.resolve - before !== 1) throw new Error(`resolve was not cached: ${mock.counts.resolve - before} requests`);
    },
  });
  for (const room of mock.rooms) await visit(`/play/${room.name}${q}`, { settle: 500, assert: roomPlays(room.name.split('/')[1]) });
  // On-screen keys (phones): the Orrery Choir's acts are key presses. Its pad
  // sends the room page's HID codes; a tap reaches the guest's input queue
  // and the world keeps ticking. A world without a pad shows none.
  const choir = mock.rooms.find((r) => r.name.endsWith('/orrery_choir@0.1.0'));
  await visit(`/play/${choir.name}${q}`, {
    settle: 500,
    assert: async (page) => {
      await roomPlays('orrery_choir keypad')(page);
      const usages = await page.$$eval('[data-testid="play-keypad"] button', (b) => b.map((x) => Number(x.getAttribute('data-usage'))));
      const want = [0x51, 0x52, 0x50, 0x4f, 0x11, 0x2c, 0x0b, 0x1e, 0x1f, 0x20, 0x21, 0x22, 0x23, 0x24, 0x25];
      if (JSON.stringify(usages) !== JSON.stringify(want)) throw new Error(`keypad sends ${usages}, not ${want}`);
      const before = Number(((await page.textContent('[data-testid="play-tick"]')) ?? '').replace(/\D/g, ''));
      for (const label of ['Excite', '+ Bass', 'Heart']) await page.getByRole('button', { name: label, exact: true }).click();
      await page.waitForTimeout(1000);
      if (await page.$('[data-testid="player-error"]')) throw new Error(await page.textContent('[data-testid="player-error"]'));
      const after = Number(((await page.textContent('[data-testid="play-tick"]')) ?? '').replace(/\D/g, ''));
      if (!(after > before)) throw new Error(`stopped ticking after taps (${before} -> ${after})`);
      console.log(`     orrery_choir: keypad ${usages.length} keys, 3 taps, tick ${before} -> ${after}`);
    },
  });
  await visit(`/play/${mock.world.name}${q}`, {
    settle: 500,
    assert: async (page) => {
      await page.waitForSelector('[data-testid="play-tick"]', { timeout: 15000 });
      if (await page.$('[data-testid="play-keypad"]')) throw new Error('the cube got a keypad');
    },
  });
  await visit(`/play/${mock.tampered}${q}`, { settle: 500, assert: refused('unverified') });
  await visit(`/play/${mock.legacy.package_sha256}${q}`, { settle: 500, assert: refused('not-world') });
  await visit(`/play/${MISSING_HASH}${q}`, { settle: 500, expectHttp: [404], assert: errorState('not_found') });
  await visit(`/play/${RATE_LIMITED_HASH}${q}`, { settle: 500, expectHttp: [429], assert: errorState('rate_limited') });
  await visit(`/play${q}`, {
    settle: 1500,
    assert: async (page) => {
      await spa(page);
      for (const h of [mock.world.package_sha256, mock.legacy.package_sha256]) {
        if (!(await page.$(`a[href^="/play/${h}"]`))) throw new Error(`/play does not list announced ${h}`);
      }
    },
  });
}
