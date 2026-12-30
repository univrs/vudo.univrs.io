// Checks that the committed browser DOL compiler (public/wasm/dol_wasm*) is
// the build recorded in public/wasm/build-info.json and wraps the dol git
// revision pinned in packages/dol-wasm/Cargo.toml:
//   npm run test:dol-wasm
// Rebuild with packages/dol-wasm/build.sh, which rewrites build-info.json.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadDolWasm } from '../tests/dol-examples/dol-wasm-node.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const wasmDir = join(root, 'public/wasm');
const failures = [];
const check = (ok, msg) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${msg}`); if (!ok) failures.push(msg); };

const cargoToml = readFileSync(join(root, 'packages/dol-wasm/Cargo.toml'), 'utf8');
const rev = cargoToml.match(/^dol = \{ git = "https:\/\/github\.com\/univrs\/dol", rev = "([0-9a-f]{40})"/m)?.[1];
check(Boolean(rev), `Cargo.toml pins dol to a full univrs/dol git rev (${rev ?? 'no rev pin'})`);

const lock = readFileSync(join(root, 'packages/dol-wasm/Cargo.lock'), 'utf8');
const lockDol = lock.split('[[package]]').find((p) => /^name = "dol"$/m.test(p)) ?? '';
const pin = lockDol.match(/^version = "([^"]+)"/m)?.[1];
check(lockDol.includes(`source = "git+https://github.com/univrs/dol?rev=${rev}#${rev}"`),
  `Cargo.lock resolves dol ${pin} from univrs/dol at ${rev?.slice(0, 8)}`);

const infoPath = join(wasmDir, 'build-info.json');
const info = existsSync(infoPath) ? JSON.parse(readFileSync(infoPath, 'utf8')) : null;
check(Boolean(info), 'public/wasm/build-info.json exists');
if (info) {
  check(info.dol_version === pin, `build-info dol_version ${info.dol_version} == locked ${pin}`);
  check(info.dol_rev === rev, `build-info dol_rev ${info.dol_rev?.slice(0, 8)} == pinned ${rev?.slice(0, 8)}`);
  for (const [file, sha] of Object.entries(info.sha256 ?? {})) {
    const actual = createHash('sha256').update(readFileSync(join(wasmDir, file))).digest('hex');
    check(actual === sha, `sha256 ${file} matches build-info (${actual.slice(0, 12)}…)`);
  }
  check(Boolean(info.sha256?.['dol_wasm_bg.wasm'] && info.sha256?.['dol_wasm.js']), 'build-info records dol_wasm_bg.wasm and dol_wasm.js');
  // compile_world's library: worlds/lib at the same pinned rev, taken by
  // build.sh from the checkout cargo resolved (its sha256 is checked above).
  check(Boolean(info.sha256?.['dol-lib.json']), 'build-info records dol-lib.json (worlds/lib at the pinned rev)');
}

const dol = await loadDolWasm(root);
const reported = typeof dol.dol_version === 'function' ? dol.dol_version() : null;
check(reported === pin, `dol_version() == ${pin} (got ${reported})`);
const smoke = dol.compile_dol('gen Probe {\n  value: string\n}\n\ndocs {\n  Probe.\n}\n');
check(smoke.success === true && smoke.metadata.version === pin, `compile_dol works and reports DOL ${smoke.metadata?.version}`);

if (failures.length) { console.log(`\n${failures.length} check(s) failed`); process.exit(1); }
console.log('\ndol-wasm build checks passed');
