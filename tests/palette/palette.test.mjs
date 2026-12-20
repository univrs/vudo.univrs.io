// Nexus palette oracle: this site matches nexus.univrs.io (ivory ground, navy ink, champagne accent,
// slate secondary; Cormorant Garamond headings, Inter body) and has one theme.
// Run: node --test tests/palette/palette.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const tracked = execFileSync('git', ['ls-files', '-co', '--exclude-standard', ...['src', 'public/about.html', 'public/favicon.svg', 'public', 'index.html', 'tailwind.config.ts', 'scripts']], { cwd: root, encoding: 'utf8' }).trim().split('\n');
const sources = tracked
  .filter((f) => /\.(html|css|jsx?|tsx?|astro|svg)$/.test(f) && !/\.test\.|^public\/demos\/|^scripts\/nexus-demos|^public\/wasm/.test(f))
  .flatMap((f) => { try { return [[f, readFileSync(join(root, f), 'utf8')]]; } catch { return []; } });

const none = (re, why) => {
  const hits = sources.filter(([, s]) => re.test(s)).map(([f, s]) => `${f}: ${s.match(re)[0]}`);
  assert.deepEqual(hits, [], why);
};

test('reads the sources it checks', () => assert.ok(sources.length >= 30, `only ${sources.length} files`));

test('no black and gold palette, and no Reserved Gold', () => {
  none(/#(080808|0c0c0a|0f0f0c|e8c25a|f4d77c|b9a06c|7a6a32|f3ecd8|fbe6b4|5f4100|4d3202|503f22|d4af37|ffd700)/i, 'old palette hex');
  none(/rgba?\(\s*(232,\s*194,\s*90|244,\s*215,\s*124|185,\s*160,\s*108|8,\s*8,\s*8)\b/, 'old palette rgb');
});

test('no old typefaces', () => none(/Cinzel|Syne|Crimson Pro|JetBrains Mono|Space Mono/, 'old font'));

test('no gold lion and no mycelium background', () => {
  assert.deepEqual(tracked.filter((f) => /sunlion-medallion/.test(f) && sources.length && existsNow(f)), []);
  none(/sunlion-medallion|hero-sun|mycelium-canvas|id="mycelium"|grain-overlay|className="vignette"|class="vignette"/i, 'old asset or ambient layer');
});

test('one theme: no light/dark switch', () => none(/data-theme|theme-toggle|ThemeToggle/, 'theme switch'));

test('Nexus tokens and fonts are in use', () => {
  const all = sources.map(([, s]) => s).join('\n');
  for (const need of ['#F8F7F2', '#0B1F44', '#C9B37E', '#6B7280', 'Cormorant Garamond', 'Inter']) assert.ok(all.includes(need), need);
});

function existsNow(f) { try { readFileSync(join(root, f)); return true; } catch { return false; } }
