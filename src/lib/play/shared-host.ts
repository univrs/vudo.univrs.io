// Loads the shared browser world host that the univrs-vudo demos use
// (public/demos/_shared/, synced and pinned by scripts/sync-demos.mjs). The
// player imports those exact files at runtime instead of bundling a copy, so
// /play and /demos/<id>/ always run the same host.

/* eslint-disable @typescript-eslint/no-explicit-any */
export type Mod = Record<string, any>;

const SHARED = '/demos/_shared/';
const load = (path: string): Promise<Mod> => import(/* @vite-ignore */ path);

export interface SharedHost {
  host: Mod; // vudo-host.js: WorldHost, CapabilityPolicy, FAMILIES, readImports, ...
  run: Mod; // spirit-run.js: SpiritRun
  io: Mod; // browser-io.js: attachBrowserIO
  gpu: Mod; // gpu-common.js: cssColor
  inspector: Mod; // inspector.js: parseInspectorFrame, kindName
  sound: Mod; // sound.js: soundFor, SoundHost (RFC 0010)
}

let shared: Promise<SharedHost> | null = null;

export function loadSharedHost(): Promise<SharedHost> {
  shared ??= Promise.all(
    ['vudo-host.js', 'spirit-run.js', 'browser-io.js', 'gpu-common.js', 'inspector.js', 'sound.js'].map((f) => load(SHARED + f)),
  ).then(([host, run, io, gpu, inspector, sound]) => ({ host, run, io, gpu, inspector, sound }));
  return shared;
}

export const loadWebGPU = () => load(`${SHARED}gpu-webgpu.js`);
export const loadWebGL2 = () => load(`${SHARED}gpu-webgl2.js`);

/**
 * A known conformance session for a published wasm: the cube demo's scripted
 * input (demos/cube/scripts.js) and the univrs-dol golden it must reach.
 * Matched by the SHA-256 of the vendored cube.wasm in demos/cube/vendor.lock.json,
 * or of another cube build known to reach the same golden (KNOWN_CUBE_BUILDS).
 */

/**
 * Other builds of the cube world verified to reach the cube golden
 * (b4bffdcb… @ tick 634) with the scripted session. Revendoring changes the
 * vendored wasm; published packages keep their own bytes, so they are listed.
 */
export const KNOWN_CUBE_BUILDS: Record<string, string> = {
  '4756eb70bff874b5fddb3a47ceaca33016c3f0562e68b956cc1f421aa05564e1': 'univrs-dol cube.wasm before world_id_ptr (dol 420e819); vendored at univrs-vudo 9af1567',
  '9d7016e1d6e59f709ac7e0a4c3b591affa6f56a228d847e12e133c0ad47d016b': 'vudo new --template world at univrs-vudo 7035c8c; published as cube@0.1.0 (package 559d6935…), node run 2026-12-06 reached the golden',
  '7959ff19b1b1d8c0ecbf76af08d7c25fc765027514c08f59e8327047e99b03f2': 'published as cube@0.1.1 (package 7f67e09b…); vudo run with the cube script reached the golden at univrs-vudo 8eebf0f (2026-12-26)',
};
export interface Conformance {
  id: string;
  wasmSha256: string;
  goldenHash: string;
  goldenTick: number;
  scripts: Mod;
}

export async function findConformance(wasmSha256: string): Promise<Conformance | null> {
  try {
    const lock = await (await fetch('/demos/cube/vendor.lock.json')).json();
    const entry = (lock.files as { vendored: string; sha256: string }[]).find((f) => f.vendored === 'vendor/cube.wasm');
    if (!entry || (entry.sha256 !== wasmSha256 && !(wasmSha256 in KNOWN_CUBE_BUILDS))) return null;
    const { GUESTS } = await load('/demos/cube/guests.js');
    const golden = (GUESTS as { id: string; golden?: { file: string; tick: number } }[]).find((g) => g.id === 'cube')?.golden;
    if (!golden) return null;
    const goldenHash = (await (await fetch(`/demos/cube/${golden.file}`)).text()).trim();
    const scripts = await load('/demos/cube/scripts.js');
    return { id: 'cube', wasmSha256, goldenHash, goldenTick: golden.tick, scripts };
  } catch {
    return null;
  }
}

/**
 * Replays the cube conformance session headless, exactly as
 * demos/cube/run.mjs scenario A does: manual clock, every capability
 * granted, no GPU backend, scripted input, frame() per step.
 */
export async function runConformance(sh: SharedHost, c: Conformance, wasm: Uint8Array) {
  const { WorldHost, CapabilityPolicy, ManualClock, defaultConfig } = sh.host;
  const clock = new ManualClock();
  const host = new WorldHost(new CapabilityPolicy('granted'), defaultConfig({ clock }));
  const run = await sh.run.SpiritRun.create(wasm, { host });
  const t0 = performance.now();
  host.setPolicy('world.render', 'granted');
  host.setUnavailable('world.render', false);
  run.init();
  const steps = c.scripts.cubeScript(0) as { dt_us: number; events: object[]; extraTick: boolean }[];
  for (const st of steps) {
    clock.advance(st.dt_us);
    for (const e of st.events) host.pushInput({ ...e });
    run.frame(0);
    if (st.extraTick) run.tick();
  }
  const out = { hash: run.stateHash() as string, tick: run.worldTick() as number, frames: steps.length, ms: performance.now() - t0 };
  run.dispose();
  return { ...out, match: out.hash === c.goldenHash && out.tick === c.goldenTick };
}
