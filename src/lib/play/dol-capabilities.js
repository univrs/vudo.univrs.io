// The `dol.capabilities.v1` custom section (RFC 0008 §7): DOL compiles a
// world's `permit spirit to use …` clause into it, as deterministic CBOR
//   { "host_caps": [family…], "fuel_max"?: uint, "nbf"?: uint, "exp"?: uint }
// The VUDO VM grants a module that carries one exactly those families; the
// /play editor does the same. Plain JS so node tests import it unchanged.

export const SECTION = 'dol.capabilities.v1';

/** LEB128 u32 at `at`; returns [value, next]. */
function leb(bytes, at) {
  let v = 0;
  let shift = 0;
  for (;;) {
    if (at >= bytes.length || shift > 28) throw new Error('truncated LEB128');
    const b = bytes[at++];
    v |= (b & 0x7f) << shift;
    if (!(b & 0x80)) return [v >>> 0, at];
    shift += 7;
  }
}

/** The content of the module's custom section `name`, or null. */
export function customSection(wasm, name) {
  if (wasm.length < 8 || wasm[0] !== 0 || wasm[1] !== 0x61 || wasm[2] !== 0x73 || wasm[3] !== 0x6d) {
    throw new Error('not a wasm module');
  }
  let at = 8;
  while (at < wasm.length) {
    const id = wasm[at++];
    let size;
    [size, at] = leb(wasm, at);
    const end = at + size;
    if (end > wasm.length) throw new Error('truncated section');
    if (id === 0) {
      let n;
      let p;
      [n, p] = leb(wasm, at);
      const got = new TextDecoder().decode(wasm.subarray(p, p + n));
      if (got === name) return wasm.subarray(p + n, end);
    }
    at = end;
  }
  return null;
}

/** Decodes the CBOR subset the section uses: uint, text, array, map. */
function cbor(bytes) {
  let at = 0;
  const arg = (info) => {
    if (info < 24) return info;
    const n = { 24: 1, 25: 2, 26: 4, 27: 8 }[info];
    if (!n || at + n > bytes.length) throw new Error('bad CBOR length');
    let v = 0n;
    for (let i = 0; i < n; i++) v = (v << 8n) | BigInt(bytes[at++]);
    return v <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(v) : v;
  };
  const item = () => {
    if (at >= bytes.length) throw new Error('truncated CBOR');
    const b = bytes[at++];
    const major = b >> 5;
    const n = arg(b & 0x1f);
    if (major === 0) return n;
    if (major === 3) {
      const s = new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(at, at + Number(n)));
      at += Number(n);
      return s;
    }
    if (major === 4) return Array.from({ length: Number(n) }, item);
    if (major === 5) {
      const m = {};
      for (let i = 0; i < Number(n); i++) {
        const k = item();
        if (typeof k !== 'string') throw new Error('a map key must be text');
        m[k] = item();
      }
      return m;
    }
    throw new Error(`CBOR major type ${major} is not used by ${SECTION}`);
  };
  const v = item();
  if (at !== bytes.length) throw new Error('trailing bytes after the CBOR map');
  return v;
}

/**
 * The families a module's `dol.capabilities.v1` section grants
 * (`world.time.v1`, …), or null when it carries no section.
 * @param {Uint8Array} wasm
 * @returns {string[] | null}
 */
export function dolCapabilities(wasm) {
  const section = customSection(wasm, SECTION);
  if (!section) return null;
  const m = cbor(section);
  if (!m || typeof m !== 'object' || !Array.isArray(m.host_caps) || !m.host_caps.every((c) => typeof c === 'string')) {
    throw new Error(`${SECTION}: no host_caps list`);
  }
  return m.host_caps;
}

/** `world.time.v1` -> `world_time`, the manifest capability name. */
export const capabilityName = (family) => family.replace(/\.v\d+$/, '').replace('.', '_');
