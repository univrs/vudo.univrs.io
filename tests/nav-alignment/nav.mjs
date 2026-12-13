// Top-nav alignment oracle on the built site (`npm run build` first) under `vite preview`.
//   NODE_PATH=$HOME/repos/tools/playwright/node_modules node tests/nav-alignment/nav.mjs
// Every visible item in the top nav (logo, links, connect, theme toggle) must have its
// visible content (text or icon, not just its 44px touch box) centred on the same line,
// in both themes and at desktop, tablet and phone widths. Fails if any item's content
// centre is more than 1px from the nav bar's centre line, or if the bar overflows.
// NAV_BASE_URL=<url> checks a deployed site instead.
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { preview } from 'vite';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright'); // resolved via NODE_PATH

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const server = process.env.NAV_BASE_URL
  ? null
  : await preview({ root, logLevel: 'error', preview: { port: 0, host: '127.0.0.1' } });
const base = process.env.NAV_BASE_URL ?? server.resolvedUrls.local[0];

const TOLERANCE = 1;
const failures = [];
const browser = await chromium.launch();
for (const theme of ['dark', 'light']) {
  for (const width of [1400, 1024, 768, 390]) {
    for (const path of ['/', '/learn', '/demos']) {
      const page = await browser.newPage({ viewport: { width, height: 800 } });
      await page.addInitScript((t) => localStorage.setItem('vudo-theme', t), theme);
      await page.goto(new URL(path, base).href, { waitUntil: 'networkidle' });
      const r = await page.evaluate(() => {
        const nav = document.querySelector('nav');
        const bar = nav.firstElementChild.getBoundingClientRect();
        const line = bar.top + bar.height / 2;
        // Visible content box: union of the item's text runs and icons.
        const contentBox = (el) => {
          const rects = [];
          const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
          for (let n = walker.nextNode(); n; n = walker.nextNode()) {
            if (!n.textContent.trim()) continue;
            const range = document.createRange();
            range.selectNodeContents(n);
            rects.push(...range.getClientRects());
          }
          el.querySelectorAll('img,svg').forEach((m) => rects.push(m.getBoundingClientRect()));
          const vis = rects.filter((q) => q.width && q.height);
          if (!vis.length) return null;
          const top = Math.min(...vis.map((q) => q.top));
          const bottom = Math.max(...vis.map((q) => q.bottom));
          return (top + bottom) / 2;
        };
        const items = [...nav.querySelectorAll('a, button')]
          .filter((el) => el.offsetParent && !el.parentElement.closest('a, button'));
        return {
          overflow: nav.firstElementChild.scrollWidth > nav.firstElementChild.clientWidth + 1,
          items: items.map((el) => ({
            label: (el.textContent.trim() || el.getAttribute('aria-label') || el.tagName).slice(0, 20),
            off: contentBox(el) === null ? 0 : contentBox(el) - line,
          })),
        };
      });
      const where = `${theme} ${width}px ${path}`;
      if (r.overflow) failures.push(`${where}: nav bar overflows horizontally`);
      for (const it of r.items) {
        if (Math.abs(it.off) > TOLERANCE) failures.push(`${where}: "${it.label}" content is ${it.off.toFixed(1)}px off the nav centre line`);
      }
      await page.close();
    }
  }
}
await browser.close();
await server?.close();
if (failures.length) {
  console.error(`FAIL nav-alignment (${failures.length})\n  ` + [...new Set(failures)].join('\n  '));
  process.exit(1);
}
console.log('ok nav-alignment: every top-nav item centred within 1px in both themes at 1400/1024/768/390px');
