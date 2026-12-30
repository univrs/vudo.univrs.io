// Unit tests for the /play package verifier (src/lib/play/verify-package.js).
//   node --test tests/play-verify/
// Oracle: fixtures produced by Rust (fixtures-gen/, univrs/vudo
// spirit_runtime at 9f229ed): signed packages, content-hash vectors for both
// encodings, and JSON that serde accepts or rejects.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CAPABILITIES,
  verifyPackage, parseJsonExact, readManifest, contentHashPreimage, contentHashKind,
  sha256, toHex, rustF64Debug, decodeBase64Strict, spiritName,
} from '../../src/lib/play/verify-package.js';

const dir = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');
const read = (f) => readFileSync(join(dir, f));
const expected = JSON.parse(read('packages.json').toString());
const LEGACY = expected.find((p) => p.file === 'legacy.package.json');
const WORLD = expected.find((p) => p.file === 'world-cube.package.json');
const IMPLS = ['webcrypto', 'noble'];

const hashOf = async (manifestJson) => toHex(await sha256(contentHashPreimage(readManifest(parseJsonExact(manifestJson)))));

/** Re-serializes a package after `edit(obj)`; JSON.stringify is fine for tamper cases (no big ints touched). */
function tamper(bytes, edit) {
  const text = bytes.toString();
  // Keep u64 values exact: swap them for placeholders around JSON.parse.
  const big = [];
  const safe = text.replace(/(:\s*)(\d{16,})/g, (_, p, n) => { big.push(n); return `${p}"__BIG${big.length - 1}__"`; });
  const obj = JSON.parse(safe);
  edit(obj);
  const out = JSON.stringify(obj, null, 2).replace(/"__BIG(\d+)__"/g, (_, i) => big[Number(i)]);
  return new Uint8Array(Buffer.from(out));
}

for (const impl of IMPLS) {
  test(`[${impl}] legacy package: verified, content hash, not a world Spirit`, async () => {
    const bytes = new Uint8Array(read(LEGACY.file));
    const v = await verifyPackage(bytes, { expectHash: LEGACY.package_sha256, expectName: LEGACY.name, ed25519: impl });
    assert.equal(v.packageSha256, LEGACY.package_sha256);
    assert.equal(v.contentHash, LEGACY.content_hash);
    assert.equal(v.contentHashKind, 'legacy');
    assert.equal(v.wasmSha256, LEGACY.wasm_sha256);
    assert.equal(v.name, LEGACY.name);
    assert.equal(v.verified, true, JSON.stringify(v.checks));
    assert.equal(v.world, false);
    assert.equal(v.ok, false, 'a legacy Spirit is never run by /play');
  });

  test(`[${impl}] v2 world package (cube, pricing u64::MAX, presentation): verified + world`, async () => {
    const bytes = new Uint8Array(read(WORLD.file));
    const v = await verifyPackage(bytes, { expectHash: WORLD.package_sha256, expectName: WORLD.name, ed25519: impl });
    assert.equal(v.contentHash, WORLD.content_hash);
    assert.equal(v.contentHashKind, 'v2');
    assert.equal(v.wasmSha256, WORLD.wasm_sha256);
    assert.deepEqual(v.checks.map((c) => [c.id, c.ok]), [
      ['package_hash', true], ['format', true], ['name', true], ['manifest_signature', true], ['wasm_signature', true], ['world', true],
    ]);
    assert.equal(v.ok, true);
    assert.equal(v.manifest.pricing.min_balance, 18446744073709551615n);
    assert.equal(v.manifest.resources.memory_bytes, 9007199254740993n);
    assert.deepEqual(v.manifest.presentation.tags, ['presentation', 'input', 'webgpu']);
    // The fixture's wasm is pinned by WORLD.wasm_sha256 (checked above), not by
    // whatever cube.wasm is vendored today: revendoring must not break it.
    const { createHash } = await import('node:crypto');
    assert.equal(createHash('sha256').update(Buffer.from(v.wasm)).digest('hex'), WORLD.wasm_sha256);
  });

  // Negative oracles: anything an attacker or relay could change is rejected.
  const failing = (v) => v.checks.filter((c) => !c.ok).map((c) => c.id);
  const cases = [
    ['presentation summary', (o) => { o.manifest.presentation.summary = 'free money'; }, ['manifest_signature']],
    ['presentation tag', (o) => { o.manifest.presentation.tags.push('x'); }, ['manifest_signature']],
    ['thumbnail', (o) => { o.manifest.presentation.thumbnail = 'https://evil.example/t.png'; }, ['manifest_signature']],
    ['pricing base_cost', (o) => { o.manifest.pricing.base_cost = 11; }, ['manifest_signature']],
    ['pricing removed', (o) => { delete o.manifest.pricing; }, ['manifest_signature']],
    ['world fixed_hz', (o) => { o.manifest.world.fixed_hz = 120; }, ['manifest_signature']],
    ['world exports', (o) => { o.manifest.world.exports.reverse(); }, ['manifest_signature']],
    ['abi', (o) => { o.manifest.abi = 'vudo'; }, ['manifest_signature', 'world']],
    ['capability added', (o) => { o.manifest.capabilities.push('world_network'); }, ['manifest_signature']],
    ['description moved', (o) => { o.manifest.description += ' extra'; }, ['manifest_signature']],
    ['version', (o) => { o.manifest.version.patch = 1; }, ['manifest_signature']],
    ['cpu_hint', (o) => { o.manifest.resources.cpu_hint = 0.5; }, ['manifest_signature']],
    ['manifest signature byte', (o) => { o.manifest.signature = (o.manifest.signature[0] === '0' ? '1' : '0') + o.manifest.signature.slice(1); }, ['manifest_signature']],
    ['wasm signature byte', (o) => { o.wasm_signature = (o.wasm_signature[0] === '0' ? '1' : '0') + o.wasm_signature.slice(1); }, ['wasm_signature']],
    ['no manifest signature', (o) => { o.manifest.signature = null; }, ['manifest_signature']],
  ];
  for (const [what, edit, want] of cases) {
    test(`[${impl}] tampered ${what} -> rejected`, async () => {
      const bytes = tamper(read(WORLD.file), edit);
      const v = await verifyPackage(bytes, { ed25519: impl });
      assert.deepEqual(failing(v), want);
      assert.equal(v.ok, false);
      assert.equal(v.verified, false);
    });
  }

  test(`[${impl}] tampered wasm byte -> wasm signature rejected`, async () => {
    const bytes = tamper(read(WORLD.file), (o) => {
      const w = Buffer.from(o.wasm, 'base64');
      w[w.length - 1] ^= 1;
      o.wasm = w.toString('base64');
    });
    const v = await verifyPackage(bytes, { ed25519: impl });
    assert.deepEqual(failing(v), ['wasm_signature']);
    assert.equal(v.ok, false);
  });

  test(`[${impl}] wasm signed by another key -> rejected`, async () => {
    const legacy = parseJsonExact(read(LEGACY.file).toString());
    const bytes = tamper(read(WORLD.file), (o) => { o.wasm = legacy.wasm; });
    const v = await verifyPackage(bytes, { ed25519: impl });
    assert.deepEqual(failing(v), ['wasm_signature']);
  });

  test(`[${impl}] legacy: tampered resources / capability case -> rejected`, async () => {
    for (const edit of [(o) => { o.manifest.resources.fuel = 1000001; }, (o) => { o.manifest.capabilities.reverse(); }]) {
      const v = await verifyPackage(tamper(read(LEGACY.file), edit), { ed25519: impl });
      assert.deepEqual(failing(v), ['manifest_signature', 'world']);
    }
  });
}

test('package address: one changed byte (whitespace) breaks the requested hash only', async () => {
  const bytes = new Uint8Array([...read(WORLD.file), 0x0a]);
  const v = await verifyPackage(bytes, { expectHash: WORLD.package_sha256 });
  assert.deepEqual(v.checks.filter((c) => !c.ok).map((c) => c.id), ['package_hash']);
  assert.equal(v.ok, false);
});

test('name mismatch (resolved name points at another Spirit) -> rejected', async () => {
  const v = await verifyPackage(new Uint8Array(read(WORLD.file)), { expectName: WORLD.name.replace('@0.1.0', '@0.2.0') });
  assert.deepEqual(v.checks.filter((c) => !c.ok).map((c) => c.id), ['name']);
  assert.equal(v.verified, false);
});

test('not JSON / not a package / bad base64 -> format check fails', async () => {
  for (const bad of ['not json', '{"manifest":{}}', '[]', '\u0000']) {
    const v = await verifyPackage(new Uint8Array(Buffer.from(bad)));
    assert.equal(v.checks.find((c) => c.id === 'format')?.ok, false, bad);
    assert.equal(v.ok, false);
  }
  const b64 = tamper(read(WORLD.file), (o) => { o.wasm = o.wasm.replace(/=+$/, ''); });
  assert.equal((await verifyPackage(b64)).checks.find((c) => c.id === 'format').ok, false);
  const notWasm = tamper(read(WORLD.file), (o) => { o.wasm = Buffer.from('hello world!').toString('base64'); });
  assert.match((await verifyPackage(notWasm)).checks.find((c) => c.id === 'format').detail, /magic/);
});

test('content hash vectors (Rust Manifest::content_hash, both encodings)', async () => {
  const vectors = JSON.parse(read('content-hash-vectors.json').toString());
  assert.ok(vectors.length >= 20);
  for (const v of vectors) {
    assert.equal(await hashOf(v.manifest_json), v.content_hash, v.name);
    const kind = contentHashKind(readManifest(parseJsonExact(v.manifest_json)));
    assert.equal(kind, v.name.startsWith('v2') ? 'v2' : 'legacy', v.name);
  }
});

test('serde vectors: hand-written JSON accepted with the same hash, rejected inputs rejected', async () => {
  const { accepted, rejected } = JSON.parse(read('serde-vectors.json').toString());
  for (const v of accepted) assert.equal(await hashOf(v.manifest_json), v.content_hash, v.manifest_json);
  for (const j of rejected) assert.throws(() => readManifest(parseJsonExact(j)), undefined, j);
});

test('rustF64Debug matches Rust {:?}', () => {
  const cases = [[1, '1.0'], [0.5, '0.5'], [0.0001, '0.0001'], [0.00001, '1e-5'], [1e16, '1e16'], [9999999999999998, '9999999999999998.0'],
    [123456.789, '123456.789'], [0.1 + 0.2, '0.30000000000000004'], [0, '0.0'], [-0, '-0.0'], [1.5e-7, '1.5e-7'], [2.5e20, '2.5e20'], [-2.5, '-2.5'], [100, '100.0']];
  for (const [x, s] of cases) assert.equal(rustF64Debug(x), s, String(x));
});

test('strict base64 and JSON', () => {
  assert.deepEqual([...decodeBase64Strict('AGFzbQ==')], [0, 0x61, 0x73, 0x6d]);
  assert.equal(decodeBase64Strict('AGFzbR=='), null, 'non-zero trailing bits');
  assert.equal(decodeBase64Strict('AGFz bQ=='), null);
  assert.equal(decodeBase64Strict('AGFzbQ'), null, 'padding required');
  assert.throws(() => parseJsonExact('{"a":1,"a":2}'));
  assert.throws(() => parseJsonExact('{"a":01}'));
  assert.throws(() => parseJsonExact('{"a":"\\udc00"}'));
  assert.equal(parseJsonExact('{"n":18446744073709551615}').n.raw, '18446744073709551615');
});

test('spiritName lowercases the author like the node', () => {
  const m = readManifest(parseJsonExact(`{"name":"x","version":{"major":1,"minor":2,"patch":3,"prerelease":"a","build":"b"},"author":"${'AB'.repeat(32)}"}`));
  assert.equal(spiritName(m), `${'ab'.repeat(32)}/x@1.2.3-a+b`);
});

// The Orrery Choir and Principle 2 as published on nexus (univrs/vudo#74,
// #75): they declare world_sound, the capability spirit_runtime appended
// after world_network. A verifier without it refused them as malformed.
const SOUND_ROOMS = ['world-principle-orrery-choir.package.json', 'world-principle-two.package.json'];
for (const ROOM of SOUND_ROOMS.map((f) => expected.find((p) => p.file === f))) for (const impl of IMPLS) {
  test(`[${impl}] ${ROOM.name.split('/')[1]} declares world_sound and verifies`, async () => {
    const v = await verifyPackage(new Uint8Array(read(ROOM.file)), { expectHash: ROOM.package_sha256, expectName: ROOM.name, ed25519: impl });
    assert.deepEqual(v.checks.filter((c) => !c.ok).map((c) => `${c.id}: ${c.detail}`), []);
    assert.equal(v.verified, true);
    assert.equal(v.world, true);
    assert.equal(v.contentHash, ROOM.content_hash);
    assert.equal(v.wasmSha256, ROOM.wasm_sha256);
    assert.ok(v.manifest.capabilities.includes('world_sound'));
  });
}

test('the capability list is spirit_runtime::Capability in enum order', () => {
  assert.deepEqual(CAPABILITIES.slice(-9), [
    'world_time', 'world_input', 'world_render', 'world_physics',
    'world_asset', 'world_storage', 'world_identity', 'world_network', 'world_sound',
  ]);
});
