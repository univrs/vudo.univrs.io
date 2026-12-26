// The in-browser DOL compiler (public/wasm/dol_wasm*, built by
// packages/dol-wasm/build.sh) and its worlds/lib bundle (dol-lib.json),
// for compiling a world on the page. Loaded once, on first use.

export interface WorldCompile {
  success: boolean;
  bytecode: number[] | Uint8Array | null;
  error: string | null;
  warnings: string[];
  fallbacks: string[];
}

interface DolWasm {
  compile_world(name: string, source: string, modules: Record<string, string>): WorldCompile;
  dol_version(): string;
}

let loading: Promise<{ dol: DolWasm; lib: Record<string, string> }> | null = null;

export function loadDolCompiler(): Promise<{ dol: DolWasm; lib: Record<string, string> }> {
  loading ??= (async () => {
    const [js, wasm, lib] = await Promise.all([
      fetch('/wasm/dol_wasm.js').then((r) => (r.ok ? r.text() : Promise.reject(new Error(`dol_wasm.js: ${r.status}`)))),
      fetch('/wasm/dol_wasm_bg.wasm').then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`dol_wasm_bg.wasm: ${r.status}`)))),
      fetch('/wasm/dol-lib.json').then((r) => (r.ok ? r.json() : Promise.reject(new Error(`dol-lib.json: ${r.status}`)))),
    ]);
    const url = URL.createObjectURL(new Blob([js], { type: 'application/javascript' }));
    try {
      const mod = await import(/* @vite-ignore */ url);
      await mod.default({ module_or_path: wasm });
      return { dol: mod as DolWasm, lib: (lib as { files: Record<string, string> }).files };
    } finally {
      URL.revokeObjectURL(url);
    }
  })();
  loading.catch(() => {
    loading = null;
  });
  return loading;
}
