// Loads the committed browser build (public/wasm/dol_wasm*) in Node.
// wasm-pack's `--target web` glue accepts the module bytes directly, so no
// fetch/DOM is needed.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export async function loadDolWasm(root) {
  const dir = join(root, 'public/wasm');
  const dol = await import(pathToFileURL(join(dir, 'dol_wasm.js')).href);
  await dol.default({ module_or_path: readFileSync(join(dir, 'dol_wasm_bg.wasm')) });
  return dol;
}
