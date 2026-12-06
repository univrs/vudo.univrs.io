// src/hooks/useCompiler.ts
import { useState, useCallback, useEffect, useRef } from 'react';

export type CompileStatus = 'idle' | 'compiling' | 'success' | 'error';

export interface CompileResult {
  bytecode: Uint8Array | null;
  messages: string[];
  ast?: object;
}

/** Whether the in-browser DOL compiler (public/wasm/dol_wasm*) loaded. */
export type CompilerState = 'loading' | 'loaded' | 'unavailable';

/** Label naming the loaded DOL compiler, e.g. "DOL 0.8.3 (browser build)". */
export function compilerLabel(state: CompilerState, dolVersion: string | null): string {
  if (state === 'loading') return 'Loading DOL compiler…';
  if (state === 'unavailable') return 'DOL compiler not loaded';
  return dolVersion ? `DOL ${dolVersion} (browser build)` : 'DOL (browser build)';
}

export interface UseCompilerReturn {
  compile: (source: string) => Promise<void>;
  status: CompileStatus;
  result: CompileResult | null;
  error: string | null;
  compileTime: number | null;
  isReady: boolean;
  /** Load state of the DOL compiler WASM inside the worker. */
  compilerState: CompilerState;
  /** DOL release reported by the loaded compiler (`dol_version()`). */
  dolVersion: string | null;
}

export function useCompiler(): UseCompilerReturn {
  const [status, setStatus] = useState<CompileStatus>('idle');
  const [result, setResult] = useState<CompileResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [compileTime, setCompileTime] = useState<number | null>(null);
  const [isReady, setIsReady] = useState(false);
  const [compilerState, setCompilerState] = useState<CompilerState>('loading');
  const [dolVersion, setDolVersion] = useState<string | null>(null);

  const workerRef = useRef<Worker | null>(null);
  const requestIdRef = useRef(0);

  // Initialize worker
  useEffect(() => {
    try {
      workerRef.current = new Worker(
        new URL('../workers/compiler.worker.ts', import.meta.url),
        { type: 'module' }
      );

      workerRef.current.onmessage = (e) => {
        const { type, success, output, error: workerError, compileTime: time } = e.data;

        if (type === 'compiler') {
          setCompilerState(e.data.loaded ? 'loaded' : 'unavailable');
          setDolVersion(e.data.version ?? null);
        } else if (type === 'result') {
          setCompileTime(time);
          if (success) {
            setResult(output);
            setError(null);
            setStatus('success');
          } else {
            setResult(null);
            setError(workerError);
            setStatus('error');
          }
        }
      };

      workerRef.current.onerror = (e) => {
        console.error('Worker error:', e);
        setError('Compiler worker failed');
        setStatus('error');
        setCompilerState('unavailable');
      };

      setIsReady(true);
    } catch (err) {
      console.error('Failed to create worker:', err);
      setIsReady(false);
      setCompilerState('unavailable');
    }

    return () => {
      workerRef.current?.terminate();
    };
  }, []);

  const compile = useCallback(async (source: string) => {
    setStatus('compiling');
    setError(null);
    setResult(null);

    const requestId = `req-${++requestIdRef.current}`;

    if (workerRef.current && isReady) {
      // Use web worker
      workerRef.current.postMessage({
        type: 'compile',
        source,
        requestId,
      });
    } else {
      // Fallback to cloud API
      try {
        const response = await fetch('/api/compile', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ source }),
        });

        const data = await response.json();

        if (data.error) {
          setError(data.error);
          setStatus('error');
        } else {
          setResult(data);
          setStatus('success');
        }
        setCompileTime(data.compileTime || null);
      } catch (err) {
        setError('Compilation failed: network error');
        setStatus('error');
      }
    }
  }, [isReady]);

  return {
    compile,
    status,
    result,
    error,
    compileTime,
    isReady,
    compilerState,
    dolVersion,
  };
}
