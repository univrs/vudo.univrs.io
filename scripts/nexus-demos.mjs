// Dresses the built copy of public/demos/ in this site's palette (the Nexus palette: ivory, navy, champagne).
//
// public/demos/ is synced from univrs/vudo and pinned by demos.lock.json, so it must stay byte-identical.
// This runs on dist/demos/ after the build instead: it maps the shared soul tokens and the few hard-coded
// colours, removes the mycelium canvas, uses the site's light/dark switch, and swaps the gold lion for this site's.
// Colours that carry meaning (entity kinds in _shared/overlay.js, the Nexus Polis lines) are left alone.
import { versionLinks } from './version-links.mjs';
import { copyFileSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const FONTS = 'https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500;600&family=Inter:wght@400;500;600&display=swap';

const TOKENS = `
/* Nexus palette (added at build time by scripts/nexus-demos.mjs) */
:root, :root[data-theme] {
  --bg: var(--nx-ground); --bg-soft: var(--nx-panel); --bg-card: var(--nx-panel);
  --gold: var(--nx-accent); --gold-bright: var(--nx-ink); --gold-dim: var(--nx-accent); --gold-dark: var(--nx-ink);
  --text: var(--nx-ink); --text-dim: var(--nx-tint); --text-muted: var(--nx-slate);
  --border: var(--nx-rule); --border-dim: var(--nx-rule); --ok: var(--nx-ok); --bad: var(--nx-err); --teal-glow: transparent;
  --mono: ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace;
  --serif: Inter, system-ui, sans-serif; --label: Inter, system-ui, sans-serif;
  --display: 'Cormorant Garamond', Georgia, serif;
}
html { font-size: 16px; }
h1, h2 { color: var(--nx-ink); font-weight: 600; font-variant-numeric: lining-nums; }
h2 { font-family: var(--display); font-size: 20px; letter-spacing: 0; text-transform: none; }
.grid > * { min-width: 0; }
@media (max-width: 1000px) { .stage-grid, .deck { grid-template-columns: minmax(0, 1fr) !important; } }
.stage-grid > *, .deck > * { min-width: 0; }
.controls { flex-wrap: wrap; }
.controls select { max-width: 100%; }
@media (max-width: 480px) { .grid.two { grid-template-columns: 1fr; } .page { padding-inline: 16px; } .title-row { flex-wrap: wrap; } .title-row .lede { min-width: 0 !important; flex-basis: 100% !important; } }
.btn.primary { background: var(--nx-ink); border-color: var(--nx-ink); color: var(--nx-ground); }
.btn.primary:hover:not(:disabled) { color: var(--nx-ground); background: var(--nx-tint); }
.stage .veil { background: rgba(11, 31, 68, 0.72) !important; color: #F8F7F2 !important; }
.stage .veil small { color: #DDD3B8; }
/* On the navy stages the status colours need their light versions. */
.stage .hud, .stage .zoom { --ok: #8fc79a; --bad: #f0a398; --text-muted: #DDD3B8; }
input, select, textarea { color: inherit; }
h3 { font-family: var(--display); }
.btn:disabled { opacity: .6; }
.stage canvas, .panel canvas { max-width: 100%; }
`;

// The 3D stages stay dark (they draw space and lit geometry), but navy and champagne instead of black and gold.
const STAGE = [
  [/rgba\(\s*(?:8,\s*8,\s*8|6,\s*7,\s*8)\s*,/g, 'rgba(11, 31, 68,'],
  [/rgba\(\s*232,\s*194,\s*90\s*,/g, 'rgba(201, 179, 126,'],
  [/rgba\(\s*244,\s*215,\s*124\s*,/g, 'rgba(201, 179, 126,'],
  [/#(?:050506|0a0a09|080808|0f0f0c)\b/gi, '#0B1F44'],
  [/#(?:e8c25a|f4d77c)\b/gi, '#C9B37E'],
  [/#(?:b9a06c|9a907a|6b6353|d4cab0)\b/gi, '#DDD3B8'],
  [/#(?:f3ecd8|e9e1cb)\b/gi, '#F8F7F2'],
  [/rgba\(\s*(?:243,\s*236,\s*216|212,\s*202,\s*176|190,\s*176,\s*150)\s*,/g, 'rgba(248, 247, 242,'],
];

const TOGGLE = '<button type="button" class="nx-toggle" data-theme-toggle aria-label="Switch between light and dark"><svg class="nx-moon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/></svg><svg class="nx-sun" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/></svg></button>';

const SOUL_JS = `// No background canvas; light and dark come from /nexus-theme.js (written at build time by scripts/nexus-demos.mjs).
export function initTheme() {}
export function initMycelium() {}
export function initSoul() {}
export const AMBIENT = '';
`;

export function dressDemos(dir) {
  const edit = (file, fn) => {
    const path = join(dir, file);
    if (!existsSync(path)) throw new Error(`nexus-demos: ${file} is missing; the synced demos changed, update scripts/nexus-demos.mjs`);
    const before = readFileSync(path, 'utf8');
    const after = fn(before);
    if (after === before) throw new Error(`nexus-demos: nothing to change in ${file}; the synced demos changed, update scripts/nexus-demos.mjs`);
    writeFileSync(path, after);
  };
  const stage = (s) => STAGE.reduce((t, [from, to]) => t.replace(from, to), s);

  edit('_shared/soul.css', (s) => s.replace(/@import url\('[^']*'\);/, `@import url('${FONTS}');`)
    // The old dark and light token blocks; TOKENS replaces both.
    .replace(/^:root \{[\s\S]*?^\}\n/m, '').replace(/^\[data-theme='light'\] \{[\s\S]*?^\}\n/m, '') + TOKENS);
  edit('_shared/soul.js', () => SOUL_JS);
  edit('_shared/gpu-common.js', (s) => s.replace('opts.clear ?? [0.06, 0.06, 0.05, 1]', 'opts.clear ?? [0.043, 0.122, 0.267, 1]'));
  edit('godseye/godseye.css', stage);
  edit('godseye/page.js', stage); // the timeline; its green and red verdict dots are untouched
  const chrome = (s) => s
    .replaceAll('https://shine.univrs.io/static/hero-sun-v2.webp', '/sunlion-navy.webp')
    .replace(/^\s*<canvas id="mycelium-canvas".*\n\s*<div class="grain-overlay".*\n\s*<div class="vignette".*\n/m, '')
    .replace(/^(\s*)<button class="btn theme-toggle".*\n/m, `$1${TOGGLE}\n`)
    .replace('</head>', '  <link rel="stylesheet" href="/nexus-theme.css">\n  <script src="/nexus-theme.js"></script>\n</head>');
  for (const page of ['abi-conformance', 'godseye', 'nexus-polis', 'world-kernel']) edit(`${page}/index.html`, chrome);
  for (const page of ['cube', 'player']) edit(`${page}/index.html`, (s) => stage(chrome(s)));
  // Thumbnails recaptured from these dressed pages (the synced ones show the old look).
  for (const id of ['abi-conformance', 'cube', 'godseye', 'nexus-polis', 'world-kernel']) {
    copyFileSync(join(process.cwd(), 'scripts/demo-thumbs', `${id}.webp`), join(dir, id, 'thumb.webp'));
  }
}

/** Vite plugin: runs once the build has written dist/. */
export const nexusDemos = () => ({
  name: 'nexus-demos',
  apply: 'build',
  closeBundle: () => {
    dressDemos(join(process.cwd(), 'dist/demos'));
    versionLinks(join(process.cwd(), 'dist'));
  },
});
