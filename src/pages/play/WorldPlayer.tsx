// Plays a verified world Spirit on the shared browser host
// (public/demos/_shared/): WebGPU, else WebGL2, else no GPU (the Spirit keeps
// ticking with world.render UNAVAILABLE). Guest-driven loop, as the univrs-vudo
// world driver runs it: init(), then frame() once per display frame; the
// guest runs its own 60 Hz accumulator from host_time_monotonic_us.
import { useEffect, useRef, useState } from 'react';
import type { Manifest } from '../../lib/play/verify-package.js';
import {
  findConformance, loadSharedHost, loadWebGL2, loadWebGPU, runConformance,
  type Conformance, type Mod,
} from '../../lib/play/shared-host';
import { keypadFor, type KeypadButton } from '../../lib/play/keypads.js';

interface Hud {
  tick: number;
  hash: string;
  fps: number;
  backend: string;
  adapter: string;
  frameStatus: string;
  input: string;
  caps: [string, string][];
}

interface InspectorRow {
  key: string;
  kind: string;
  pos: string;
}

type ConformanceState =
  | { state: 'none' }
  | { state: 'running'; c: Conformance }
  | { state: 'done'; c: Conformance; hash: string; tick: number; match: boolean; ms: number };

/** declared manifest capability `world_render` -> host family query `world.render` */
const familyOf = (cap: string) => (cap.startsWith('world_') ? `world.${cap.slice(6)}` : null);

export function WorldPlayer({ wasm, wasmSha256, manifest }: { wasm: Uint8Array; wasmSha256: string; manifest: Manifest }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [hud, setHud] = useState<Hud | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [log, setLog] = useState<string[]>([]);
  const [inspector, setInspector] = useState<{ count: number; rows: InspectorRow[] } | null>(null);
  const [conf, setConf] = useState<ConformanceState>({ state: 'none' });
  const [sound, setSound] = useState('-');
  // On-screen keys (phones): a tap is the key_down then key_up a keyboard
  // sends, pushed into the same host input queue.
  const [keypad, setKeypad] = useState<KeypadButton[][] | null>(null);
  const tapRef = useRef<((usage: number) => void) | null>(null);

  useEffect(() => {
    let alive = true;
    let raf = 0;
    let cleanup: (() => void) | null = null;
    const say = (m: string) => alive && setLog((l) => [`${new Date().toISOString().slice(11, 23)}  ${m}`, ...l].slice(0, 40));

    (async () => {
      const sh = await loadSharedHost();
      const { WorldHost, CapabilityPolicy, defaultConfig, systemClock, FAMILIES, FUNCTIONS, MODULE, CAP_STATE, statusName, readImports } = sh.host;
      const canvas = canvasRef.current;
      if (!alive || !canvas) return;

      // Capabilities: grant exactly the world_* families the signed manifest
      // declares. Like the univrs-vudo world driver, refuse a guest that
      // imports a family it did not declare.
      const declared = new Set(manifest.capabilities.map(familyOf).filter(Boolean) as string[]);
      const missing = new Set<string>();
      for (const imp of readImports(wasm) as { module: string; name: string }[]) {
        if (imp.module !== MODULE) continue;
        const fam = (FUNCTIONS as { name: string; family: string }[]).find((f) => f.name === imp.name)?.family;
        const q = fam?.replace(/\.v1$/, '');
        if (q && q !== 'world.core' && !declared.has(q)) missing.add(`${q} (${imp.name})`);
      }
      if (missing.size) {
        setError(`The Spirit imports capabilities its signed manifest does not declare: ${[...missing].join(', ')}. Not running it.`);
        return;
      }
      const policy = new CapabilityPolicy('denied');
      for (const q of declared) policy.set(q, 'granted');

      // Renderer: WebGPU first, WebGL2 as the lazy fallback (RFC 0003 §14.3).
      let backend: Mod | null = null;
      let lost: string | null = null;
      const onLost = (why: string) => {
        lost = why;
        say(`GPU lost: ${why}; world.render is UNAVAILABLE and the Spirit keeps ticking`);
      };
      try {
        backend = await (await loadWebGPU()).createWebGPUBackend(canvas, { onLost });
      } catch (e) {
        say(`WebGPU unavailable (${e instanceof Error ? e.message : e})`);
      }
      if (!backend) {
        try {
          backend = (await loadWebGL2()).createWebGL2Backend(canvas, { onLost }) ?? null;
        } catch (e) {
          say(`WebGL2 unavailable (${e instanceof Error ? e.message : e})`);
        }
      }
      if (!alive) return;
      backend?.setClearColor(sh.gpu.cssColor('#0B1F44'));

      const host = new WorldHost(policy, defaultConfig({ clock: systemClock() }));
      if (backend) host.setGpuBackend(backend);
      const applyCaps = () => host.setUnavailable('world.render', !backend || lost !== null);
      applyCaps();
      let run: Mod;
      try {
        run = await sh.run.SpiritRun.create(wasm, { host });
      } catch (e) {
        setError(`The Spirit does not link against the browser host: ${e instanceof Error ? e.message : e}`);
        host.dispose();
        return;
      }
      if (!alive) {
        run.dispose();
        return;
      }
      const io = sh.io.attachBrowserIO(host, canvas, { onLock: (on: boolean) => say(`pointer lock ${on ? 'acquired' : 'released'}`) });
      // Sound (RFC 0010): a world that declares world_sound and exports
      // world_tick_us() is heard. Connected before init() so the voices it
      // defines there are kept; audio starts on the first click or key press
      // (browsers allow audio only after a gesture). Playback never touches
      // the world, so its state is the same with or without sound.
      const { host: voices, reason } = sh.sound.soundFor(run, declared.has('world.sound'));
      setSound(voices ? 'click the view to hear it' : reason);
      const startSound = () => {
        if (!voices || voices.started) return;
        voices.start();
        setSound('on');
        say('sound on');
      };
      canvas.addEventListener('pointerdown', startSound);
      canvas.addEventListener('keydown', startSound);
      const KIND = sh.io.KIND as { KEY_DOWN: number; KEY_UP: number };
      tapRef.current = (usage: number) => {
        startSound();
        host.pushInput({ kind: KIND.KEY_DOWN, modifiers: 0, code: usage, x: 0, y: 0 });
        host.pushInput({ kind: KIND.KEY_UP, modifiers: 0, code: usage, x: 0, y: 0 });
      };
      setKeypad(keypadFor(manifest.name, sh.io.HID as Record<string, number>));
      const s = run.init();
      say(`init() -> ${statusName(s)} · renderer ${backend ? `${backend.name} (${backend.detail})` : 'none: world.render UNAVAILABLE'} · state hash via ${run.hashKind}`);

      const STATE = Object.fromEntries(Object.entries(CAP_STATE as Record<string, number>).map(([k, v]) => [v, k]));
      let fpsFrames = 0;
      let fpsAt = performance.now();
      let fps = 0;
      let hudAt = 0;
      let inspAt = 0;
      const frame = (now: number) => {
        applyCaps();
        try {
          run.frame();
        } catch (e) {
          setError(`The Spirit trapped in frame(): ${e instanceof Error ? e.message : e}`);
          return;
        }
        fpsFrames++;
        if (now - fpsAt >= 1000) {
          fps = (fpsFrames * 1000) / (now - fpsAt);
          fpsFrames = 0;
          fpsAt = now;
        }
        if (now - hudAt > 100) {
          hudAt = now;
          setHud({
            tick: run.worldTick(),
            hash: run.stateHash(),
            fps,
            backend: backend ? (lost ? `${backend.name} (lost)` : backend.name) : 'none',
            adapter: backend ? backend.detail : 'no WebGPU adapter, no WebGL2 context',
            frameStatus: `frame() ${statusName(run.lastFrameStatus)} · render ${statusName(run.renderStatus())}`,
            input: `${host.input.length} queued · guest ${host.pointerLocked ? 'holds pointer lock' : 'unlocked'}`,
            caps: (FAMILIES as { name: string; query: string }[]).map((f) => [f.name, STATE[host.capabilityState(f.query)]]),
          });
        }
        if (now - inspAt > 250 && run.has('inspect')) {
          inspAt = now;
          try {
            const b = run.inspect();
            if (b) {
              const fr = sh.inspector.parseInspectorFrame(b);
              const recs = fr.records as { index: number; generation: number; kind: number; pos: { sector: bigint[]; local: number[] } }[];
              setInspector({
                count: recs.length,
                rows: recs.slice(0, 12).map((r) => ({
                  key: `${r.index}:${r.generation}`,
                  kind: sh.inspector.kindName(r.kind),
                  pos: r.pos.sector.map((sec, i) => (Number(sec) * 1024 + r.pos.local[i] / 65536).toFixed(2)).join(', '),
                })),
              });
            }
          } catch (e) {
            setInspector(null);
            say(`inspector: ${e instanceof Error ? e.message : e}`);
          }
        }
        raf = requestAnimationFrame(frame);
      };
      raf = requestAnimationFrame(frame);

      (window as unknown as { __play?: object }).__play = {
        get tick() { return run.worldTick(); },
        get hash() { return run.stateHash(); },
        get backend() { return backend ? backend.name : 'none'; },
      };
      cleanup = () => {
        tapRef.current = null;
        cancelAnimationFrame(raf);
        canvas.removeEventListener('pointerdown', startSound);
        canvas.removeEventListener('keydown', startSound);
        voices?.stop();
        io.detach();
        run.dispose();
      };

      // Known conformance session (the cube): replay it headless on a fresh
      // instance and compare with the univrs-dol golden.
      const c = await findConformance(wasmSha256);
      if (c && alive) {
        setConf({ state: 'running', c });
        const r = await runConformance(sh, c, wasm);
        if (!alive) return;
        setConf({ state: 'done', c, ...r });
        say(`conformance (${c.id} script): ${r.hash.slice(0, 16)}… @ tick ${r.tick} — ${r.match ? 'MATCH' : 'MISMATCH'} golden ${c.goldenHash.slice(0, 16)}… @ ${c.goldenTick}`);
      }
    })().catch((e) => alive && setError(`Player failed: ${e instanceof Error ? e.message : e}`));

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      cleanup?.();
    };
  }, [wasm, wasmSha256, manifest]);

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px] items-start">
      <section>
        <div className="relative aspect-video w-full overflow-hidden rounded-sm border border-[var(--border-color)] bg-[var(--nx-ground)]">
          <canvas
            ref={canvasRef}
            tabIndex={0}
            aria-label="Spirit render surface"
            className="block w-full h-full outline-none focus-visible:shadow-[inset_0_0_0_1px_transparent] cursor-grab touch-none"
          />
          {hud && (
            <span className="absolute left-3 top-2 font-mono text-[11px] text-[#C9B37E] pointer-events-none">
              {hud.backend} · tick {hud.tick} · {hud.hash.slice(0, 12)}
            </span>
          )}
          {error && (
            <div className="absolute inset-0 flex items-center justify-center p-6 bg-[rgb(var(--nx-ground-rgb)/0.8)] text-center text-[var(--nx-err)]" data-testid="player-error">
              {error}
            </div>
          )}
        </div>
        {keypad && (
          <div className="mt-3 flex flex-col gap-2" data-testid="play-keypad">
            {keypad.map((row, r) => (
              <div key={r} className="flex flex-wrap gap-2">
                {row.map((b) => (
                  <button
                    key={b.code}
                    type="button"
                    data-usage={b.usage}
                    onClick={() => tapRef.current?.(b.usage)}
                    className="min-h-[44px] px-3 rounded-sm border border-[var(--border-color)] bg-[var(--bg-surface)] font-mono text-sm text-[var(--text-primary)] hover:border-[var(--nx-accent)]"
                  >
                    {b.label}
                  </button>
                ))}
              </div>
            ))}
          </div>
        )}
        <p className="mt-3 text-[var(--text-muted)] text-base">
          Click the view to focus it, then use the keyboard, pointer and wheel. Every event becomes an InputEvent v1 record in the
          Spirit's <code className="font-mono text-sm">host_input_poll</code> queue.
        </p>
        <div className="mt-4 rounded-sm border border-[var(--border-color)] bg-[var(--bg-surface)]/80 p-4">
          <h3 className="font-display text-sm tracking-[0.2em] uppercase text-[var(--nx-accent)] mb-2">Log</h3>
          <div className="font-mono text-xs text-[var(--text-secondary)] max-h-44 overflow-auto space-y-0.5">
            {log.map((l, i) => (
              <div key={i}>{l}</div>
            ))}
          </div>
        </div>
      </section>

      <aside className="flex flex-col gap-4">
        <Panel title="World">
          <div className="flex gap-6 mb-3">
            <Stat k="tick" v={hud ? hud.tick.toLocaleString() : '-'} id="play-tick" />
            <Stat k="fps" v={hud?.fps ? hud.fps.toFixed(0) : '-'} />
          </div>
          <Kv k="state hash">
            <span className="font-mono text-xs text-[var(--nx-accent)] break-all" data-testid="play-hash">
              {hud?.hash ?? '-'}
            </span>
          </Kv>
          <Kv k="loop">guest-driven: frame() per display frame; the Spirit runs {manifest.world?.fixed_hz ?? 60} Hz itself</Kv>
          <Kv k="input">{hud?.input ?? '-'}</Kv>
          <Kv k="sound">
            <span data-testid="play-sound">{sound}</span>
          </Kv>
        </Panel>

        <Panel title="Renderer">
          <Kv k="backend">
            <span data-testid="play-backend">{hud?.backend ?? '-'}</span>
          </Kv>
          <Kv k="adapter">{hud?.adapter ?? '-'}</Kv>
          <Kv k="status">{hud?.frameStatus ?? '-'}</Kv>
        </Panel>

        {conf.state !== 'none' && (
          <Panel title="Conformance">
            <div data-testid="play-conformance" data-match={conf.state === 'done' ? String(conf.match) : ''}>
              {conf.state === 'running' ? (
                <span className="text-[var(--text-muted)]">running the {conf.c.id} script headless…</span>
              ) : (
                <>
                  <span className={`inline-block mb-2 px-2 py-0.5 rounded-sm border font-mono text-[11px] uppercase tracking-wider ${conf.match ? 'demo-badge-pass' : 'demo-badge-fail'}`}>
                    {conf.match ? 'golden match' : 'golden mismatch'}
                  </span>
                  <Kv k="script">{conf.c.id} scripted input, {conf.c.scripts.CUBE_FRAMES ?? 600} frames, manual clock · {conf.ms.toFixed(0)} ms</Kv>
                  <Kv k="replay">
                    <span className="font-mono text-xs break-all">
                      {conf.hash} @ tick {conf.tick}
                    </span>
                  </Kv>
                  <Kv k="golden">
                    <span className="font-mono text-xs break-all">
                      {conf.c.goldenHash} @ tick {conf.c.goldenTick}
                    </span>
                  </Kv>
                </>
              )}
            </div>
          </Panel>
        )}

        <Panel title="Capabilities">
          <table className="w-full text-sm">
            <tbody>
              {(hud?.caps ?? []).map(([name, st]) => (
                <tr key={name}>
                  <td className="py-0.5 text-[var(--text-secondary)]">{name}</td>
                  <td className={`py-0.5 text-right font-mono text-xs ${st === 'GRANTED' ? 'text-[var(--nx-ok)]' : st === 'DENIED' || st === 'UNAVAILABLE' ? 'text-[var(--nx-err)]' : 'text-[var(--text-muted)]'}`}>
                    {st}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>

        {inspector && (
          <Panel title={`Inspector · ${inspector.count} entities`}>
            <table className="w-full text-xs font-mono">
              <tbody>
                {inspector.rows.map((r) => (
                  <tr key={r.key}>
                    <td className="py-0.5 text-[var(--text-muted)]">{r.key}</td>
                    <td className="py-0.5 text-[var(--text-secondary)]">{r.kind}</td>
                    <td className="py-0.5 text-right text-[var(--text-secondary)]">{r.pos}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>
        )}
      </aside>
    </div>
  );
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-sm border border-[var(--border-color)] bg-[var(--bg-surface)]/85 backdrop-blur-sm p-4">
      <h3 className="font-display text-sm tracking-[0.2em] uppercase text-[var(--nx-accent)] mb-3">{title}</h3>
      {children}
    </section>
  );
}

function Stat({ k, v, id }: { k: string; v: string; id?: string }) {
  return (
    <div className="flex flex-col">
      <span className="text-[10px] tracking-[0.2em] uppercase text-[var(--text-muted)]">{k}</span>
      <span className="font-display text-3xl text-[var(--nx-accent)] leading-none" data-testid={id}>
        {v}
      </span>
    </div>
  );
}

function Kv({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[88px_minmax(0,1fr)] gap-2 py-0.5 text-sm">
      <span className="text-[10px] pt-1 tracking-[0.15em] uppercase text-[var(--text-muted)]">{k}</span>
      <span className="text-[var(--text-secondary)] min-w-0">{children}</span>
    </div>
  );
}
