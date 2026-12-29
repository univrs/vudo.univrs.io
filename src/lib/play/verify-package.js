// Verifies a nexus `SignedPackage` in the browser before /play runs it
// (RFC 0004 D4c). Plain ESM + JSDoc so `node --test` runs it unchanged;
// types for the React app are in verify-package.d.ts.
//
// What a node checks (univrs/network spirit_host::verify, univrs/vudo
// vudo_cli::node::SignedPackage::verify), and what this module repeats:
//   1. package address: SHA-256 of the exact bytes == the requested hash;
//   2. the bytes deserialize as {manifest, wasm, wasm_signature} with the
//      field types serde would accept (strict JSON; u64 values stay exact);
//   3. manifest signature: Ed25519(author key, Manifest::content_hash(),
//      signature), with content_hash computed exactly as spirit_runtime
//      does (legacy preimage, or the v2 tagged, length-prefixed one);
//   4. wasm signature: Ed25519(author key, SHA-256(wasm), wasm_signature),
//      wasm is strict standard base64 and starts with the \0asm magic;
//   5. (by name) the signed manifest really is author/name@version;
//   6. it is a world Spirit: manifest abi == "vudo_world_v1".
// Source of truth: univrs/vudo vudo/spirit_runtime/src/manifest.rs
// (`content_hash`, `CONTENT_HASH_V2_TAG`), signature.rs (`verify_prehashed`).

import * as noble from '@noble/ed25519';

export const WORLD_ABI = 'vudo_world_v1';

/** `0xFF "vudo.manifest.content.v2" 0x00` (spirit_runtime CONTENT_HASH_V2_TAG). */
export const CONTENT_HASH_V2_TAG = new Uint8Array([0xff, ...new TextEncoder().encode('vudo.manifest.content.v2'), 0x00]);

/** spirit_runtime::Capability, in enum order (snake_case = serde + Display). */
export const CAPABILITIES = Object.freeze([
  'network_listen', 'network_connect', 'network_broadcast', 'network_receive',
  'storage_read', 'storage_write', 'storage_delete',
  'spawn_sandbox', 'cross_sandbox_call',
  'sensor_time', 'sensor_random', 'sensor_environment',
  'actuator_log', 'actuator_notify', 'actuator_credit',
  'world_time', 'world_input', 'world_render', 'world_physics',
  'world_asset', 'world_storage', 'world_identity', 'world_network', 'world_sound',
]);

/** PricingModel serde defaults (spirit_runtime pricing.rs). */
const PRICING_FIELDS = /** @type {const} */ ([
  ['base_cost', 100n], ['per_fuel_cost', 1n], ['per_memory_byte_cost', 0n],
  ['per_storage_read_cost', 0n], ['per_storage_write_cost', 0n],
  ['per_network_op_cost', 0n], ['min_balance', 1000n],
]);

const enc = new TextEncoder();
const U64_MAX = (1n << 64n) - 1n;
const U32_MAX = 0xffffffffn;

// ---------------------------------------------------------------------------
// Strict JSON (RFC 8259) that keeps numbers as their source text, rejects
// duplicate keys and lone surrogates. JSON.parse would round u64 values above
// 2^53 and keep the last of two duplicate keys; serde does neither.
// ---------------------------------------------------------------------------

/** A JSON number, kept as written. */
export class JsonNumber {
  /** @param {string} raw */
  constructor(raw) { this.raw = raw; }
  get isInteger() { return /^-?(0|[1-9]\d*)$/.test(this.raw); }
}

/**
 * @param {string} text
 * @returns {any} objects are null-prototype records, numbers are JsonNumber
 */
export function parseJsonExact(text) {
  let i = 0;
  const fail = (/** @type {string} */ m) => { throw new SyntaxError(`JSON: ${m} at ${i}`); };
  const ws = () => { while (i < text.length && ' \t\n\r'.includes(text[i])) i++; };
  /** @returns {any} */
  const value = () => {
    ws();
    const c = text[i];
    if (c === '{') {
      i++;
      const o = Object.create(null);
      ws();
      if (text[i] === '}') { i++; return o; }
      for (;;) {
        ws();
        if (text[i] !== '"') fail('expected key');
        const k = string();
        if (Object.prototype.hasOwnProperty.call(o, k)) fail(`duplicate key "${k}"`);
        ws();
        if (text[i++] !== ':') fail('expected :');
        o[k] = value();
        ws();
        if (text[i] === ',') { i++; continue; }
        if (text[i] === '}') { i++; return o; }
        fail('expected , or }');
      }
    }
    if (c === '[') {
      i++;
      const a = [];
      ws();
      if (text[i] === ']') { i++; return a; }
      for (;;) {
        a.push(value());
        ws();
        if (text[i] === ',') { i++; continue; }
        if (text[i] === ']') { i++; return a; }
        fail('expected , or ]');
      }
    }
    if (c === '"') return string();
    for (const [lit, v] of /** @type {const} */ ([['true', true], ['false', false], ['null', null]])) {
      if (text.startsWith(lit, i)) { i += lit.length; return v; }
    }
    const m = /^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?/.exec(text.slice(i, i + 400));
    if (!m || !m[0]) fail('unexpected token');
    i += /** @type {RegExpExecArray} */ (m)[0].length;
    return new JsonNumber(/** @type {RegExpExecArray} */ (m)[0]);
  };
  const string = () => {
    i++; // opening quote
    let out = '';
    for (;;) {
      if (i >= text.length) fail('unterminated string');
      const ch = text.charCodeAt(i);
      if (ch === 0x22) { i++; break; }
      if (ch < 0x20) fail('control character in string');
      if (ch === 0x5c) {
        const e = text[i + 1];
        i += 2;
        const simple = /** @type {Record<string, string>} */ ({ '"': '"', '\\': '\\', '/': '/', b: '\b', f: '\f', n: '\n', r: '\r', t: '\t' })[e];
        if (simple !== undefined) { out += simple; continue; }
        if (e !== 'u') fail('bad escape');
        const hex4 = () => {
          const h = text.slice(i, i + 4);
          if (!/^[0-9a-fA-F]{4}$/.test(h)) fail('bad \\u escape');
          i += 4;
          return parseInt(h, 16);
        };
        const u = hex4();
        if (u >= 0xd800 && u <= 0xdbff) {
          if (text[i] !== '\\' || text[i + 1] !== 'u') fail('lone leading surrogate');
          i += 2;
          const lo = hex4();
          if (lo < 0xdc00 || lo > 0xdfff) fail('invalid trailing surrogate');
          out += String.fromCharCode(u, lo);
        } else if (u >= 0xdc00 && u <= 0xdfff) {
          fail('lone trailing surrogate');
        } else {
          out += String.fromCharCode(u);
        }
        continue;
      }
      if (ch >= 0xd800 && ch <= 0xdfff) {
        // Only well-formed pairs (TextDecoder never produces lone ones, but a
        // caller might pass any JS string).
        const lo = text.charCodeAt(i + 1);
        if (ch > 0xdbff || !(lo >= 0xdc00 && lo <= 0xdfff)) fail('lone surrogate');
        out += text[i] + text[i + 1];
        i += 2;
        continue;
      }
      out += text[i++];
    }
    return out;
  };
  const v = value();
  ws();
  if (i !== text.length) fail('trailing characters');
  return v;
}

// ---------------------------------------------------------------------------
// serde-shaped field readers. Each throws with the field path on a type
// serde would reject, so "verified" never covers a package a node refuses.
// ---------------------------------------------------------------------------

const isObj = (/** @type {any} */ v) => v !== null && typeof v === 'object' && !Array.isArray(v) && !(v instanceof JsonNumber);
const has = (/** @type {any} */ o, /** @type {string} */ k) => Object.prototype.hasOwnProperty.call(o, k);

/** @param {any} o @param {string} k @param {string} path */
function reqStr(o, k, path) {
  if (!has(o, k) || typeof o[k] !== 'string') throw new TypeError(`${path}.${k}: expected a string`);
  return /** @type {string} */ (o[k]);
}
/** Option<String>: absent or null => null. @param {any} o @param {string} k @param {string} path */
function optStr(o, k, path) {
  if (!has(o, k) || o[k] === null) return null;
  if (typeof o[k] !== 'string') throw new TypeError(`${path}.${k}: expected a string or null`);
  return /** @type {string} */ (o[k]);
}
/** @param {any} v @param {string} path @param {bigint} max */
function uint(v, path, max) {
  if (!(v instanceof JsonNumber) || !v.isInteger || v.raw.startsWith('-')) throw new TypeError(`${path}: expected an unsigned integer`);
  const n = BigInt(v.raw);
  if (n > max) throw new TypeError(`${path}: out of range`);
  return n;
}
/** Option<u64>. @param {any} o @param {string} k @param {string} path */
function optU64(o, k, path) {
  if (!has(o, k) || o[k] === null) return null;
  return uint(o[k], `${path}.${k}`, U64_MAX);
}
/** Vec<String> with #[serde(default)]: absent => [], null is an error. @param {any} o @param {string} k @param {string} path */
function strList(o, k, path) {
  if (!has(o, k)) return [];
  const v = o[k];
  if (!Array.isArray(v) || v.some((x) => typeof x !== 'string')) throw new TypeError(`${path}.${k}: expected a list of strings`);
  return /** @type {string[]} */ (v);
}

/**
 * @typedef {{major: number, minor: number, patch: number, prerelease: string|null, build: string|null}} SemVer
 * @typedef {{memory_bytes: bigint|null, fuel: bigint|null, cpu_hint: number|null}} Resources
 * @typedef {{exports: string[], fixed_hz: number}} WorldSection
 * @typedef {{summary: string|null, tags: string[], thumbnail: string|null}} Presentation
 * @typedef {Record<(typeof PRICING_FIELDS)[number][0], bigint>} Pricing
 * @typedef {{
 *   name: string, version: SemVer, author: string, description: string|null,
 *   license: string|null, repository: string|null, abi: string|null,
 *   capabilities: string[], pricing: Pricing|null, resources: Resources|null,
 *   world: WorldSection|null, presentation: Presentation|null, signature: string|null,
 * }} Manifest
 */

/**
 * Reads a manifest the way serde reads spirit_runtime::Manifest.
 * @param {any} m parsed with parseJsonExact
 * @returns {Manifest}
 */
export function readManifest(m, path = 'manifest') {
  if (!isObj(m)) throw new TypeError(`${path}: expected an object`);
  const v = m.version;
  if (!isObj(v)) throw new TypeError(`${path}.version: expected {major, minor, patch, ...}`);
  for (const k of ['major', 'minor', 'patch']) if (!has(v, k)) throw new TypeError(`${path}.version.${k}: missing`);
  const version = {
    major: Number(uint(v.major, `${path}.version.major`, U32_MAX)),
    minor: Number(uint(v.minor, `${path}.version.minor`, U32_MAX)),
    patch: Number(uint(v.patch, `${path}.version.patch`, U32_MAX)),
    prerelease: optStr(v, 'prerelease', `${path}.version`),
    build: optStr(v, 'build', `${path}.version`),
  };
  const capabilities = strList(m, 'capabilities', path);
  for (const c of capabilities) if (!CAPABILITIES.includes(c)) throw new TypeError(`${path}.capabilities: unknown capability "${c}"`);
  if (has(m, 'dependencies') && !isObj(m.dependencies)) throw new TypeError(`${path}.dependencies: expected an object`);

  /** @type {Pricing|null} */
  let pricing = null;
  if (has(m, 'pricing') && m.pricing !== null) {
    if (!isObj(m.pricing)) throw new TypeError(`${path}.pricing: expected an object`);
    pricing = /** @type {Pricing} */ ({});
    for (const [k, dflt] of PRICING_FIELDS) pricing[k] = has(m.pricing, k) ? uint(m.pricing[k], `${path}.pricing.${k}`, U64_MAX) : dflt;
  }

  /** @type {Resources|null} */
  let resources = null;
  if (has(m, 'resources') && m.resources !== null) {
    const r = m.resources;
    if (!isObj(r)) throw new TypeError(`${path}.resources: expected an object`);
    let cpu = null;
    if (has(r, 'cpu_hint') && r.cpu_hint !== null) {
      if (!(r.cpu_hint instanceof JsonNumber)) throw new TypeError(`${path}.resources.cpu_hint: expected a number`);
      cpu = Number(r.cpu_hint.raw);
      if (!Number.isFinite(cpu)) throw new TypeError(`${path}.resources.cpu_hint: out of range`);
    }
    resources = { memory_bytes: optU64(r, 'memory_bytes', `${path}.resources`), fuel: optU64(r, 'fuel', `${path}.resources`), cpu_hint: cpu };
  }

  /** @type {WorldSection|null} */
  let world = null;
  if (has(m, 'world') && m.world !== null) {
    if (!isObj(m.world)) throw new TypeError(`${path}.world: expected an object`);
    if (!has(m.world, 'fixed_hz')) throw new TypeError(`${path}.world.fixed_hz: missing`);
    world = { exports: strList(m.world, 'exports', `${path}.world`), fixed_hz: Number(uint(m.world.fixed_hz, `${path}.world.fixed_hz`, U32_MAX)) };
  }

  /** @type {Presentation|null} */
  let presentation = null;
  if (has(m, 'presentation') && m.presentation !== null) {
    const p = m.presentation;
    if (!isObj(p)) throw new TypeError(`${path}.presentation: expected an object`);
    presentation = { summary: optStr(p, 'summary', `${path}.presentation`), tags: strList(p, 'tags', `${path}.presentation`), thumbnail: optStr(p, 'thumbnail', `${path}.presentation`) };
  }

  return {
    name: reqStr(m, 'name', path),
    version,
    author: reqStr(m, 'author', path),
    description: optStr(m, 'description', path),
    license: optStr(m, 'license', path),
    repository: optStr(m, 'repository', path),
    abi: optStr(m, 'abi', path),
    capabilities,
    pricing,
    resources,
    world,
    presentation,
    signature: optStr(m, 'signature', path),
  };
}

/** SemVer Display: `1.2.3[-pre][+build]`. @param {SemVer} v */
export const versionString = (v) => `${v.major}.${v.minor}.${v.patch}${v.prerelease !== null ? `-${v.prerelease}` : ''}${v.build !== null ? `+${v.build}` : ''}`;

/** `author/name@version`, the name a node resolves (author lowercased). @param {Manifest} m */
export const spiritName = (m) => `${m.author.toLowerCase()}/${m.name}@${versionString(m.version)}`;

// ---------------------------------------------------------------------------
// Manifest::content_hash()
// ---------------------------------------------------------------------------

/** Rust `{:?}` of a Capability: the PascalCase variant name. @param {string} snake */
const capDebug = (snake) => snake.split('_').map((w) => w[0].toUpperCase() + w.slice(1)).join('');

/**
 * Rust `{:?}` of an f64 (core::fmt float_to_general_debug): shortest
 * round-trip digits; exponential (`1e-5`, `2.5e20`) when the magnitude is
 * < 1e-4 or >= 1e16, else decimal with at least one fractional digit.
 * @param {number} x
 */
export function rustF64Debug(x) {
  if (Number.isNaN(x)) return 'NaN';
  if (!Number.isFinite(x)) return x < 0 ? '-inf' : 'inf';
  const sign = x < 0 || Object.is(x, -0) ? '-' : '';
  const a = Math.abs(x);
  if (a === 0) return `${sign}0.0`;
  // JS toExponential() without an argument gives the shortest round-trip
  // digits, as Rust's Grisu/Ryu-based formatter does.
  const [mant, expS] = a.toExponential().split('e');
  const digits = mant.replace('.', '');
  const exp = Number(expS);
  if (a < 1e-4 || a >= 1e16) {
    return `${sign}${digits[0]}${digits.length > 1 ? `.${digits.slice(1)}` : ''}e${exp}`;
  }
  // Decimal: digits d0 d1 ... with the point after position exp + 1.
  let intPart, frac;
  if (exp >= 0) {
    intPart = digits.slice(0, exp + 1).padEnd(exp + 1, '0');
    frac = digits.slice(exp + 1);
  } else {
    intPart = '0';
    frac = '0'.repeat(-exp - 1) + digits;
  }
  return `${sign}${intPart}.${frac || '0'}`;
}

/** Rust `{:?}` of Option<u64> / Option<f64>. */
const optDebug = (/** @type {bigint|number|null} */ v) =>
  v === null ? 'None' : `Some(${typeof v === 'bigint' ? v.toString() : rustF64Debug(v)})`;

class Preimage {
  constructor() { /** @type {Uint8Array[]} */ this.parts = []; }
  /** @param {Uint8Array} b */ bytes(b) { this.parts.push(b); }
  /** @param {string} s */ utf8(s) { this.parts.push(enc.encode(s)); }
  /** @param {bigint} v */ u64(v) { const b = new Uint8Array(8); new DataView(b.buffer).setBigUint64(0, v, true); this.parts.push(b); }
  /** @param {number} v */ u32(v) { const b = new Uint8Array(4); new DataView(b.buffer).setUint32(0, v, true); this.parts.push(b); }
  /** @param {string} s */ str(s) { const b = enc.encode(s); this.u64(BigInt(b.length)); this.parts.push(b); }
  /** @template T @param {T|null} v @param {(x: T) => void} put */
  opt(v, put) { if (v === null) this.parts.push(new Uint8Array([0])); else { this.parts.push(new Uint8Array([1])); put(v); } }
  /** @param {string[]} xs */ list(xs) { this.u64(BigInt(xs.length)); for (const s of xs) this.str(s); }
  concat() {
    const out = new Uint8Array(this.parts.reduce((n, p) => n + p.length, 0));
    let o = 0;
    for (const p of this.parts) { out.set(p, o); o += p.length; }
    return out;
  }
}

/** Which encoding content_hash uses for `m`. @param {Manifest} m */
export const contentHashKind = (m) =>
  m.abi !== null || m.pricing !== null || m.world !== null || m.presentation !== null ? 'v2' : 'legacy';

/**
 * The exact SHA-256 preimage of Manifest::content_hash() (signature excluded;
 * license, repository and dependencies are not signed).
 * @param {Manifest} m
 */
export function contentHashPreimage(m) {
  const p = new Preimage();
  if (contentHashKind(m) === 'legacy') {
    p.utf8(m.name);
    p.utf8(versionString(m.version));
    p.utf8(m.author);
    if (m.description !== null) p.utf8(m.description);
    for (const c of m.capabilities) p.utf8(capDebug(c));
    const r = m.resources;
    if (r) p.utf8(`resources:${optDebug(r.memory_bytes)}:${optDebug(r.fuel)}:${optDebug(r.cpu_hint)}`);
    return p.concat();
  }
  p.bytes(CONTENT_HASH_V2_TAG);
  p.str(m.name);
  p.str(versionString(m.version));
  p.str(m.author);
  p.opt(m.description, (d) => p.str(d));
  p.list(m.capabilities);
  p.opt(m.resources, (r) => {
    p.opt(r.memory_bytes, (v) => p.u64(v));
    p.opt(r.fuel, (v) => p.u64(v));
    p.opt(r.cpu_hint, (v) => { const b = new DataView(new ArrayBuffer(8)); b.setFloat64(0, v, true); p.u64(b.getBigUint64(0, true)); });
  });
  p.opt(m.abi, (a) => p.str(a));
  p.opt(m.pricing, (pr) => { for (const [k] of PRICING_FIELDS) p.u64(pr[k]); });
  p.opt(m.world, (w) => { p.list(w.exports); p.u32(w.fixed_hz); });
  p.opt(m.presentation, (pr) => {
    p.opt(pr.summary, (s) => p.str(s));
    p.list(pr.tags);
    p.opt(pr.thumbnail, (t) => p.str(t));
  });
  return p.concat();
}

// ---------------------------------------------------------------------------
// Crypto helpers
// ---------------------------------------------------------------------------

/** @param {Uint8Array} b */
export async function sha256(b) {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', /** @type {BufferSource} */ (b)));
}

/** @param {Uint8Array} b */
export const toHex = (b) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');

/** hex::decode (either case), with an exact byte length. @param {string} s @param {number} len */
function fromHex(s, len) {
  if (s.length !== len * 2 || !/^[0-9a-fA-F]*$/.test(s)) return null;
  const out = new Uint8Array(len);
  for (let i = 0; i < len; i++) out[i] = parseInt(s.slice(i * 2, i * 2 + 2), 16);
  return out;
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const B64_INDEX = new Map([...B64].map((c, i) => [c, i]));

/**
 * base64 STANDARD engine decode (padding required, canonical: non-zero
 * trailing bits are rejected, like the Rust `base64` crate). Null if invalid.
 * @param {string} s
 */
export function decodeBase64Strict(s) {
  if (s.length % 4 !== 0 || !/^[A-Za-z0-9+/]*(={0,2})$/.test(s)) return null;
  const pad = s.endsWith('==') ? 2 : s.endsWith('=') ? 1 : 0;
  const n = (s.length / 4) * 3 - pad;
  const out = new Uint8Array(n);
  let o = 0;
  for (let i = 0; i < s.length; i += 4) {
    const c = [0, 1, 2, 3].map((j) => (s[i + j] === '=' ? 0 : /** @type {number} */ (B64_INDEX.get(s[i + j]))));
    const v = (c[0] << 18) | (c[1] << 12) | (c[2] << 6) | c[3];
    if (o < n) out[o++] = (v >> 16) & 255;
    if (o < n) out[o++] = (v >> 8) & 255;
    if (o < n) out[o++] = v & 255;
  }
  if (pad === 1 && (/** @type {number} */ (B64_INDEX.get(s[s.length - 2])) & 0x3) !== 0) return null;
  if (pad === 2 && (/** @type {number} */ (B64_INDEX.get(s[s.length - 3])) & 0xf) !== 0) return null;
  return out;
}

/** @typedef {'webcrypto'|'noble'} Ed25519Impl */

/** @type {Promise<boolean>|null} */
let webCryptoEd25519 = null;
/** Whether this runtime's WebCrypto verifies Ed25519 (probed once). */
export function hasWebCryptoEd25519() {
  webCryptoEd25519 ??= (async () => {
    try {
      // RFC 8032 test 1 public key: a valid point.
      const pk = /** @type {Uint8Array} */ (fromHex('d75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a', 32));
      await crypto.subtle.importKey('raw', /** @type {BufferSource} */ (pk), { name: 'Ed25519' }, false, ['verify']);
      return true;
    } catch {
      return false;
    }
  })();
  return webCryptoEd25519;
}

/**
 * Ed25519 verify. WebCrypto where the browser has it, else @noble/ed25519
 * (RFC 8032 mode, zip215: false). Any error is a failed verification.
 * @param {Uint8Array} sig @param {Uint8Array} msg @param {Uint8Array} pk
 * @param {Ed25519Impl} impl
 */
export async function ed25519Verify(sig, msg, pk, impl) {
  try {
    if (impl === 'webcrypto') {
      const key = await crypto.subtle.importKey('raw', /** @type {BufferSource} */ (pk), { name: 'Ed25519' }, false, ['verify']);
      return await crypto.subtle.verify({ name: 'Ed25519' }, key, /** @type {BufferSource} */ (sig), /** @type {BufferSource} */ (msg));
    }
    return await noble.verifyAsync(sig, msg, pk, { zip215: false });
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// verifyPackage
// ---------------------------------------------------------------------------

/**
 * @typedef {'package_hash'|'format'|'name'|'manifest_signature'|'wasm_signature'|'world'} CheckId
 * @typedef {{id: CheckId, label: string, ok: boolean, detail: string}} Check
 * @typedef {{
 *   ok: boolean, verified: boolean, world: boolean, checks: Check[],
 *   packageSha256: string, manifest: Manifest|null, name: string|null,
 *   contentHash: string|null, contentHashKind: 'legacy'|'v2'|null,
 *   wasm: Uint8Array|null, wasmSha256: string|null, ed25519: Ed25519Impl,
 * }} Verification
 */

/**
 * Verifies a package. `verified` = every authenticity check passed (address,
 * format, name, both signatures); `ok` = verified and a world Spirit, the
 * only thing /play runs.
 * @param {Uint8Array} bytes exact bytes the node served
 * @param {{expectHash?: string|null, expectName?: string|null, ed25519?: Ed25519Impl}} [opts]
 * @returns {Promise<Verification>}
 */
export async function verifyPackage(bytes, opts = {}) {
  const impl = opts.ed25519 ?? ((await hasWebCryptoEd25519()) ? 'webcrypto' : 'noble');
  /** @type {Check[]} */
  const checks = [];
  const add = (/** @type {CheckId} */ id, /** @type {string} */ label, /** @type {boolean} */ ok, /** @type {string} */ detail) => checks.push({ id, label, ok, detail });
  const packageSha256 = toHex(await sha256(bytes));
  /** @type {Verification} */
  const out = { ok: false, verified: false, world: false, checks, packageSha256, manifest: null, name: null, contentHash: null, contentHashKind: null, wasm: null, wasmSha256: null, ed25519: impl };

  if (opts.expectHash != null) {
    const want = opts.expectHash.toLowerCase();
    add('package_hash', 'Package address', packageSha256 === want,
      packageSha256 === want ? `SHA-256 of the bytes is ${packageSha256}` : `SHA-256 of the bytes is ${packageSha256}, not the requested ${want}`);
  }

  /** @type {Manifest} */
  let m;
  /** @type {Uint8Array} */
  let wasm;
  /** @type {string} */
  let wasmSig;
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    const pkg = parseJsonExact(text);
    if (!isObj(pkg)) throw new TypeError('package: expected an object');
    m = readManifest(pkg.manifest);
    const w64 = reqStr(pkg, 'wasm', 'package');
    wasmSig = reqStr(pkg, 'wasm_signature', 'package');
    const w = decodeBase64Strict(w64);
    if (!w) throw new TypeError('package.wasm: not standard base64');
    if (w.length < 8 || w[0] !== 0 || w[1] !== 0x61 || w[2] !== 0x73 || w[3] !== 0x6d) throw new TypeError('package.wasm: missing the \\0asm magic');
    wasm = w;
  } catch (e) {
    add('format', 'Signed package', false, e instanceof Error ? e.message : String(e));
    return out;
  }
  out.manifest = m;
  out.name = spiritName(m);
  out.wasm = wasm;
  out.wasmSha256 = toHex(await sha256(wasm));
  add('format', 'Signed package', true, `{manifest, wasm, wasm_signature}; wasm ${wasm.length} B`);

  if (opts.expectName != null) {
    const ok = opts.expectName === out.name;
    add('name', 'Spirit name', ok, ok ? out.name : `the signed manifest is ${out.name}, not ${opts.expectName}`);
  }

  const preimage = contentHashPreimage(m);
  const contentHash = await sha256(preimage);
  out.contentHash = toHex(contentHash);
  out.contentHashKind = contentHashKind(m);
  const author = fromHex(m.author, 32);
  const msig = m.signature === null ? null : fromHex(m.signature, 64);
  let manifestOk = false;
  let detail;
  if (!author) detail = 'author is not a 32-byte hex Ed25519 key';
  else if (m.signature === null) detail = 'no signature';
  else if (!msig) detail = 'signature is not 64 hex bytes';
  else {
    manifestOk = await ed25519Verify(msig, contentHash, author, impl);
    detail = manifestOk
      ? `Ed25519 by the author over the ${out.contentHashKind} content hash ${out.contentHash}`
      : `signature does not verify over the ${out.contentHashKind} content hash ${out.contentHash}`;
  }
  add('manifest_signature', 'Manifest signature', manifestOk, detail);

  const wsig = fromHex(wasmSig, 64);
  let wasmOk = false;
  if (author && wsig) wasmOk = await ed25519Verify(wsig, await sha256(wasm), author, impl);
  add('wasm_signature', 'WASM signature', wasmOk,
    !wsig ? 'wasm_signature is not 64 hex bytes'
      : wasmOk ? `Ed25519 by the author over SHA-256(wasm) ${out.wasmSha256}` : `signature does not verify over SHA-256(wasm) ${out.wasmSha256}`);

  out.world = m.abi === WORLD_ABI;
  add('world', 'World Spirit', out.world, out.world ? `abi = "${WORLD_ABI}"` : `abi is ${m.abi === null ? 'absent (legacy "vudo")' : `"${m.abi}"`}, not "${WORLD_ABI}"`);

  out.verified = checks.filter((c) => c.id !== 'world').every((c) => c.ok);
  out.ok = out.verified && out.world;
  return out;
}
