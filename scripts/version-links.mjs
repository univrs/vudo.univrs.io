// Puts a content hash on the CSS and JS links of the built pages, so browsers never pair a new page with an old file.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const hash = (file) => createHash('sha256').update(readFileSync(file)).digest('hex').slice(0, 8);

export function versionLinks(dist) {
  const files = readdirSync(dist, { recursive: true }).map((f) => join(dist, f));
  const rewrite = (file, pattern) => {
    const before = readFileSync(file, 'utf8');
    const after = before.replace(pattern, (_, open, path, close) =>
      `${open}${path}?v=${hash(path.startsWith('/') ? join(dist, path) : join(dirname(file), path))}${close}`);
    if (after !== before) writeFileSync(file, after);
  };
  // First soul.js, the demos' theme module, where scripts import it. Only that one: the engine modules are shared and must load once.
  for (const f of files.filter((f) => /[\\/]demos[\\/].*\.(js|html)$/.test(f))) rewrite(f, /(from ')(\.\.\/_shared\/soul\.js)(')/g);
  // Then the pages. Vite already hashes the names in /assets/.
  for (const f of files.filter((f) => f.endsWith('.html'))) rewrite(f, /((?:href|src)=")((?!https?:|\/\/|\/assets\/)[^"?]+\.(?:css|js))(")/g);
}
