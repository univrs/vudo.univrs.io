// /play/editor: write a DOL world, compile it in the browser exactly as
// `dol compile` does (compile_world over worlds/lib at the pinned dol rev),
// and play it on the same browser host as a published Spirit.
//
// Grants follow the VUDO VM: a module with a dol.capabilities.v1 section
// (its `permit spirit to use …` clause) gets exactly those families; a
// module without one gets the world families it imports, and the page says
// which rule applied. Nothing here is signed or published.
import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import checklist from '../../play-examples/checklist.dol?raw';
import { loadDolCompiler } from '../../lib/play/dol-compiler';
import { capabilityName, dolCapabilities } from '../../lib/play/dol-capabilities.js';
import { loadSharedHost } from '../../lib/play/shared-host';
import type { Manifest } from '../../lib/play/verify-package.js';
import { WorldPlayer } from './WorldPlayer';

interface Built {
  wasm: Uint8Array;
  sha256: string;
  manifest: Manifest;
  grantRule: string;
  warnings: string[];
}

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', bytes as Uint8Array<ArrayBuffer>);
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** The world families a module imports, outside world.core (always granted). */
async function importedFamilies(wasm: Uint8Array): Promise<string[]> {
  const sh = await loadSharedHost();
  const { FUNCTIONS, MODULE, readImports } = sh.host;
  const fams = new Set<string>();
  for (const imp of readImports(wasm) as { module: string; name: string }[]) {
    if (imp.module !== MODULE) continue;
    const fam = (FUNCTIONS as { name: string; family: string }[]).find((f) => f.name === imp.name)?.family;
    if (fam && fam !== 'world.core.v1') fams.add(fam);
  }
  return [...fams].sort();
}

function editorManifest(capabilities: string[]): Manifest {
  return {
    name: 'editor',
    version: { major: 0, minor: 0, patch: 0, prerelease: null, build: null },
    author: '',
    description: 'compiled in the browser, not signed',
    license: null,
    repository: null,
    abi: 'vudo_world_v1',
    capabilities,
    pricing: null,
    resources: null,
    world: null,
    presentation: null,
    signature: null,
  };
}

export function PlayEditor() {
  const [source, setSource] = useState(checklist);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [built, setBuilt] = useState<Built | null>(null);

  const compile = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const { dol, lib } = await loadDolCompiler();
      const r = dol.compile_world('editor.dol', source, lib);
      if (!r.success || !r.bytecode) {
        setBuilt(null);
        setError(r.error ?? 'compile failed');
        return;
      }
      if (r.fallbacks.length) {
        setBuilt(null);
        setError(`These functions need the old emitter, which \`dol compile --deny-fallback\` refuses:\n${r.fallbacks.join('\n')}`);
        return;
      }
      const wasm = Uint8Array.from(r.bytecode);
      const declared = dolCapabilities(wasm);
      const families = declared ?? (await importedFamilies(wasm));
      setBuilt({
        wasm,
        sha256: await sha256Hex(wasm),
        manifest: editorManifest(families.map(capabilityName)),
        grantRule: declared ? 'from its permit clause (dol.capabilities.v1)' : 'no permit clause: the world families it imports',
        warnings: r.warnings,
      });
    } catch (e) {
      setBuilt(null);
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }, [source]);

  return (
    <div className="relative min-h-screen text-[var(--text-primary)] antialiased">
      <main className="relative z-10 pt-20">
        <section className="max-w-7xl mx-auto px-6 pt-10 pb-6">
          <p className="text-xs tracking-[0.3em] uppercase text-[var(--nx-accent)] mb-3">
            <Link to="/demos" className="hover:text-[var(--nx-accent)]">Demos</Link> / <Link to="/play" className="hover:text-[var(--nx-accent)]">Play</Link> / Editor
          </p>
          <h1 className="font-display text-3xl md:text-5xl font-light mb-4">
            Write a <span className="text-[var(--nx-accent)]">world in DOL</span>
          </h1>
          <p className="text-lg text-[var(--text-secondary)] max-w-3xl leading-relaxed">
            Compiled here, in your browser, to the same bytes <code className="font-mono text-base">dol compile</code> writes, with the
            <code className="font-mono text-base"> worlds/lib</code> libraries (ui, music, principle) at the site's pinned DOL. It runs on the
            same host as a published Spirit. Nothing is signed or sent anywhere.
          </p>
        </section>

        <section className="max-w-7xl mx-auto px-6 pb-24 grid gap-6">
          <textarea
            value={source}
            onChange={(e) => setSource(e.target.value)}
            spellCheck={false}
            aria-label="DOL source"
            data-testid="editor-source"
            className="w-full h-[28rem] p-4 rounded-sm bg-[var(--bg-surface)] border border-[var(--border-color)] font-mono text-sm leading-relaxed text-[var(--text-primary)] focus:outline-none focus:border-[rgb(var(--nx-champagne-rgb)/0.6)]"
          />
          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={compile}
              disabled={busy}
              data-testid="editor-compile"
              className="px-5 py-2 rounded-sm border border-[rgb(var(--nx-champagne-rgb)/0.6)] text-[var(--nx-accent)] hover:bg-[var(--border-color)] tracking-[0.15em] uppercase text-sm disabled:opacity-50"
            >
              {busy ? 'Compiling…' : 'Compile & play'}
            </button>
            <button
              type="button"
              onClick={() => setSource(checklist)}
              className="px-4 py-2 text-sm text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              Reset to the example
            </button>
            {built && (
              <span className="font-mono text-xs text-[var(--text-secondary)]" data-testid="editor-ok" data-sha256={built.sha256}>
                {built.wasm.length.toLocaleString()} bytes · sha256 {built.sha256.slice(0, 16)}… · grants {built.manifest.capabilities.join(', ') || 'none'} ({built.grantRule})
              </span>
            )}
          </div>
          {error && (
            <pre className="whitespace-pre-wrap font-mono text-sm text-[var(--nx-err)]" data-testid="editor-error">
              {error}
            </pre>
          )}
          {built && built.warnings.length > 0 && (
            <pre className="whitespace-pre-wrap font-mono text-xs text-[var(--text-muted)]">{built.warnings.map((w) => `warning: ${w}`).join('\n')}</pre>
          )}
          {built && <WorldPlayer key={built.sha256} wasm={built.wasm} wasmSha256={built.sha256} manifest={built.manifest} />}
        </section>
      </main>
    </div>
  );
}
