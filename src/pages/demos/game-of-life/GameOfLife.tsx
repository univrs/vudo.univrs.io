import { useEffect, useRef, useState, useCallback } from 'react';
import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import initWasm, * as wasmBindings from '../../../wasm/game-of-life/game_of_life.js';

// Configuration
const CONFIG = {
  gridSize: 100,
  cellSize: 8,
  wrapEdges: true,
  colors: { dead: '#0B1F44', alive: '#C9B37E' }
};

export function GameOfLife() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [wasmReady, setWasmReady] = useState(false);
  const [running, setRunning] = useState(false);
  const [generation, setGeneration] = useState(0);
  const [aliveCount, setAliveCount] = useState(0);
  const [speed, setSpeed] = useState(10);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const animationRef = useRef<number | null>(null);
  const lastFrameRef = useRef(0);

  // Load WASM module
  useEffect(() => {
    async function loadWasm() {
      try {
        // Initialize WASM with binary from public directory
        await initWasm('/demos/game-of-life/game_of_life_bg.wasm');
        wasmBindings.init(CONFIG.gridSize, CONFIG.gridSize, CONFIG.wrapEdges);
        setWasmReady(true);
        setLoading(false);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load WASM');
        setLoading(false);
      }
    }

    loadWasm();

    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
    };
  }, []);

  const render = useCallback(() => {
    const canvas = canvasRef.current;
    if (!wasmReady || !canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const cells = wasmBindings.get_cells();
    const width = wasmBindings.get_width();
    const cs = CONFIG.cellSize;

    ctx.fillStyle = CONFIG.colors.dead;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = CONFIG.colors.alive;
    for (let i = 0; i < cells.length; i++) {
      if (cells[i] === 1) {
        const x = (i % width) * cs;
        const y = Math.floor(i / width) * cs;
        ctx.fillRect(x, y, cs - 0.5, cs - 0.5);
      }
    }

    setGeneration(Number(wasmBindings.get_generation()));
    setAliveCount(Number(wasmBindings.get_alive_count()));
  }, [wasmReady]);

  const gameLoop = useCallback((timestamp: number) => {
    if (!running || !wasmReady) return;

    const elapsed = timestamp - lastFrameRef.current;
    const frameInterval = 1000 / speed;

    if (elapsed >= frameInterval) {
      wasmBindings.step();
      render();
      lastFrameRef.current = timestamp - (elapsed % frameInterval);
    }

    animationRef.current = requestAnimationFrame(gameLoop);
  }, [running, wasmReady, speed, render]);

  // Initial render when WASM is ready
  useEffect(() => {
    if (wasmReady) {
      render();
    }
  }, [wasmReady, render]);

  // Handle animation loop
  useEffect(() => {
    if (running && wasmReady) {
      lastFrameRef.current = performance.now();
      animationRef.current = requestAnimationFrame(gameLoop);
    }
    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
    };
  }, [running, wasmReady, gameLoop]);

  const toggleRunning = () => {
    setRunning(!running);
  };

  const step = () => {
    if (wasmReady) {
      wasmBindings.step();
      render();
    }
  };

  const clear = () => {
    setRunning(false);
    if (animationRef.current) {
      cancelAnimationFrame(animationRef.current);
    }
    if (wasmReady) {
      wasmBindings.reset();
      render();
    }
  };

  const randomize = () => {
    if (wasmReady) {
      wasmBindings.randomize_grid(0.3);
      render();
    }
  };

  const loadPattern = (pattern: string) => {
    if (wasmReady) {
      const cx = Math.floor(CONFIG.gridSize / 2) - 5;
      const cy = Math.floor(CONFIG.gridSize / 2) - 5;
      wasmBindings.load_pattern(pattern, cx, cy);
      render();
    }
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!wasmReady || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const x = Math.floor((e.clientX - rect.left) / CONFIG.cellSize);
    const y = Math.floor((e.clientY - rect.top) / CONFIG.cellSize);
    wasmBindings.toggle_cell(x, y);
    render();
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[var(--bg-primary)] flex items-center justify-center">
        <div className="text-center">
          <div className="w-12 h-12 border-2 border-[rgb(var(--nx-champagne-rgb)/0.3)] border-t-[var(--nx-accent)] rounded-full animate-spin mx-auto mb-4" />
          <p className="text-[var(--text-muted)] text-sm tracking-widest uppercase">
            Loading Spirit...
          </p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-[var(--bg-primary)] flex items-center justify-center p-4">
        <div className="max-w-md text-center">
          <div className="text-4xl mb-4">⚠️</div>
          <h2 className="text-xl text-[var(--nx-err)] mb-2">WASM Loading Error</h2>
          <p className="text-[var(--text-muted)] mb-4">{error}</p>
          <Link to="/" className="text-[var(--nx-accent)] hover:underline">
            ← Back to Home
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--bg-primary)] pt-20 pb-12 px-4">
      <div className="max-w-4xl mx-auto">
        <motion.div
          initial={{ y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center mb-8"
        >
          <Link to="/" className="text-[var(--text-muted)] text-sm hover:text-[var(--nx-accent)] transition-colors mb-4 inline-block">
            ← Back to VUDO
          </Link>
          <h1 className="text-3xl md:text-4xl font-light text-[var(--text-primary)] mb-2">
            Game of Life Spirit
          </h1>
          <p className="text-[var(--text-muted)]">
            Conway's cellular automaton, specified in DOL, running as WASM
          </p>
        </motion.div>

        <motion.div
          initial={false}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.2 }}
          className="bg-[var(--nx-ground)] rounded-xl p-4 md:p-6 border border-[rgb(var(--nx-champagne-rgb)/0.2)]"
        >
          {/* Stats */}
          <div className="flex justify-center gap-8 mb-4 text-sm">
            <div>
              <span className="text-[var(--text-muted)]">Generation: </span>
              <span className="text-[var(--nx-accent)] font-mono">{generation}</span>
            </div>
            <div>
              <span className="text-[var(--text-muted)]">Alive: </span>
              <span className="text-[var(--nx-accent)] font-mono">{aliveCount}</span>
            </div>
            <div>
              <span className="text-[var(--text-muted)]">Grid: </span>
              <span className="text-[var(--text-primary)] font-mono">{CONFIG.gridSize}×{CONFIG.gridSize}</span>
            </div>
          </div>

          {/* Canvas */}
          <div className="flex justify-center mb-4">
            <canvas
              ref={canvasRef}
              width={800}
              height={800}
              onClick={handleCanvasClick}
              className="rounded-lg cursor-crosshair max-w-full"
              style={{ imageRendering: 'pixelated' }}
            />
          </div>

          {/* Controls */}
          <div className="flex flex-wrap justify-center gap-2 mb-4">
            <button
              onClick={toggleRunning}
              className="px-4 py-2 bg-[var(--bg-hover)] text-[var(--nx-accent)] rounded hover:bg-[var(--border-color)] transition-colors"
            >
              {running ? '⏸ Pause' : '▶ Start'}
            </button>
            <button
              onClick={step}
              className="px-4 py-2 bg-[var(--bg-hover)] text-[var(--nx-accent)] rounded hover:bg-[var(--border-color)] transition-colors"
            >
              ⏭ Step
            </button>
            <button
              onClick={clear}
              className="px-4 py-2 bg-[rgb(var(--nx-err-rgb)/0.1)] text-[var(--nx-err)] rounded hover:bg-[rgb(var(--nx-err-rgb)/0.2)] transition-colors"
            >
              🗑 Clear
            </button>
            <button
              onClick={randomize}
              className="px-4 py-2 bg-[var(--bg-hover)] text-[var(--nx-accent)] rounded hover:bg-[var(--border-color)] transition-colors"
            >
              🎲 Random
            </button>
          </div>

          {/* Speed control */}
          <div className="flex items-center justify-center gap-4 mb-4">
            <span className="text-[var(--text-muted)] text-sm">Speed:</span>
            <input
              type="range"
              min="1"
              max="60"
              value={speed}
              onChange={(e) => setSpeed(parseInt(e.target.value))}
              className="w-32 accent-[var(--nx-accent)]"
            />
            <span className="text-[var(--text-primary)] font-mono text-sm w-8">{speed}</span>
          </div>

          {/* Pattern selector */}
          <div className="flex flex-wrap justify-center gap-2">
            <span className="text-[var(--text-muted)] text-sm self-center">Patterns:</span>
            {['glider', 'blinker', 'toad', 'beacon', 'pulsar', 'glider_gun'].map((pattern) => (
              <button
                key={pattern}
                onClick={() => loadPattern(pattern)}
                className="px-3 py-1 text-xs bg-[var(--nx-ground)] text-[var(--text-muted)] rounded hover:text-[var(--nx-accent)] hover:bg-[rgb(var(--nx-ground-rgb)/0.8)] transition-colors capitalize"
              >
                {pattern.replace('_', ' ')}
              </button>
            ))}
          </div>
        </motion.div>

        {/* Source code links */}
        <motion.div
          initial={false}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.4 }}
          className="mt-8 p-6 bg-[rgb(var(--nx-ground-rgb)/0.5)] rounded-xl border border-[rgb(var(--nx-champagne-rgb)/0.2)]"
        >
          <h3 className="text-center text-[var(--text-primary)] mb-4">Designed in DOL</h3>
          <p className="text-center text-[var(--text-muted)] text-sm mb-4">
            The Spirit is specified in DOL (Domain Ontology Language) source code. The WASM running on
            this page was built from a hand-written Rust port of that source
            (<span className="text-[var(--nx-accent)]">Rust → WASM</span> via wasm-bindgen), not from compiler output.
          </p>
          <div className="flex flex-wrap justify-center gap-4">
            <a
              href="https://github.com/univrs/dol/tree/main/examples/spirits/game-of-life"
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 py-2 bg-[var(--bg-hover)] text-[var(--nx-accent)] rounded hover:bg-[var(--border-color)] transition-colors text-sm flex items-center gap-2"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0024 12c0-6.63-5.37-12-12-12z"/>
              </svg>
              View Source on GitHub
            </a>
          </div>
        </motion.div>

        {/* DOL Pipeline Explanation */}
        <motion.div
          initial={false}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.5 }}
          className="mt-6 p-6 bg-[rgb(var(--nx-ground-rgb)/0.5)] rounded-xl border border-[rgb(var(--nx-champagne-rgb)/0.2)]"
        >
          <h3 className="text-center text-[var(--text-primary)] mb-2">Intended DOL Compilation Pipeline</h3>
          <p className="text-center text-[var(--text-muted)] text-xs mb-6">
            Planned — not implemented end-to-end. <code className="text-[var(--nx-accent)]">dol-codegen</code> emits
            Rust from these files, but that output does not yet build this demo.
          </p>

          {/* Pipeline Diagram */}
          <div className="flex flex-wrap items-center justify-center gap-2 mb-6 text-sm">
            <div className="px-3 py-2 bg-[var(--bg-hover)] text-[var(--nx-accent)] rounded border border-[rgb(var(--nx-champagne-rgb)/0.3)]">
              <span className="font-mono">.dol</span>
              <div className="text-xs text-[var(--text-secondary)] mt-1">Source</div>
            </div>
            <span className="text-[var(--text-muted)]">→</span>
            <div className="px-3 py-2 bg-[var(--bg-hover)] text-[var(--nx-accent)] rounded border border-[rgb(var(--nx-champagne-rgb)/0.3)]">
              <span className="font-mono">.rs</span>
              <div className="text-xs text-[var(--text-secondary)] mt-1">Rust</div>
            </div>
            <span className="text-[var(--text-muted)]">→</span>
            <div className="px-3 py-2 bg-[var(--bg-hover)] text-[var(--nx-accent)] rounded border border-[rgb(var(--nx-champagne-rgb)/0.3)]">
              <span className="font-mono">.wasm</span>
              <div className="text-xs text-[var(--text-secondary)] mt-1">WebAssembly</div>
            </div>
            <span className="text-[var(--text-muted)]">→</span>
            <div className="px-3 py-2 bg-[rgb(var(--nx-teal-rgb)/0.1)] text-[var(--nx-teal)] rounded border border-[rgb(var(--nx-teal-rgb)/0.3)]">
              <span className="font-mono">.js</span>
              <div className="text-xs text-[var(--text-secondary)] mt-1">Browser</div>
            </div>
          </div>

          {/* Step by Step */}
          <div className="space-y-4 text-sm">
            <div className="bg-[var(--nx-ground)] rounded-lg p-4">
              <div className="flex items-start gap-3">
                <span className="flex-shrink-0 w-6 h-6 rounded-full bg-[var(--bg-hover)] text-[var(--nx-accent)] flex items-center justify-center text-xs font-bold">1</span>
                <div>
                  <h4 className="text-[var(--text-primary)] font-medium mb-1">DOL Source → Rust Code</h4>
                  <p className="text-[var(--text-muted)] text-xs mb-2">
                    The DOL compiler (<code className="text-[var(--nx-accent)]">dol-codegen</code>) transforms ontology definitions into idiomatic Rust:
                  </p>
                  <code className="block bg-[var(--nx-ground)] text-[var(--nx-accent)] p-2 rounded text-xs overflow-x-auto">
                    dol-codegen --target rust src/effects/browser.dol -o codegen/rust/src/generated/
                  </code>
                  <p className="text-[var(--text-muted)] text-xs mt-2">
                    <span className="text-[var(--nx-accent)]">gen</span> → Rust structs/enums |
                    <span className="text-[var(--nx-accent)] ml-1">fun</span> → pure functions |
                    <span className="text-[var(--nx-accent)] ml-1">sex var</span> → thread_local! with RefCell
                  </p>
                </div>
              </div>
            </div>

            <div className="bg-[var(--nx-ground)] rounded-lg p-4">
              <div className="flex items-start gap-3">
                <span className="flex-shrink-0 w-6 h-6 rounded-full bg-[var(--bg-hover)] text-[var(--nx-accent)] flex items-center justify-center text-xs font-bold">2</span>
                <div>
                  <h4 className="text-[var(--text-primary)] font-medium mb-1">Rust → WebAssembly</h4>
                  <p className="text-[var(--text-muted)] text-xs mb-2">
                    Cargo compiles the generated Rust to WASM binary:
                  </p>
                  <code className="block bg-[var(--nx-ground)] text-[var(--nx-accent)] p-2 rounded text-xs overflow-x-auto">
                    cargo build --target wasm32-unknown-unknown --release
                  </code>
                </div>
              </div>
            </div>

            <div className="bg-[var(--nx-ground)] rounded-lg p-4">
              <div className="flex items-start gap-3">
                <span className="flex-shrink-0 w-6 h-6 rounded-full bg-[var(--bg-hover)] text-[var(--nx-accent)] flex items-center justify-center text-xs font-bold">3</span>
                <div>
                  <h4 className="text-[var(--text-primary)] font-medium mb-1">WASM → JavaScript Bindings</h4>
                  <p className="text-[var(--text-muted)] text-xs mb-2">
                    wasm-bindgen generates JS glue code for browser integration:
                  </p>
                  <code className="block bg-[var(--nx-ground)] text-[var(--nx-accent)] p-2 rounded text-xs overflow-x-auto">
                    wasm-bindgen target/wasm32-unknown-unknown/release/game_of_life.wasm --out-dir web --target web
                  </code>
                </div>
              </div>
            </div>
          </div>

          {/* DOL Language Features */}
          <div className="mt-6 pt-4 border-t border-[rgb(var(--nx-champagne-rgb)/0.1)]">
            <h4 className="text-center text-[var(--text-muted)] text-xs uppercase tracking-widest mb-4">DOL Language Features Used</h4>
            <div className="grid grid-cols-3 gap-4 text-center text-xs">
              <div>
                <span className="text-[var(--nx-accent)] font-mono">gen</span>
                <p className="text-[var(--text-muted)] mt-1">Pure data types (Cell, Grid, Position)</p>
              </div>
              <div>
                <span className="text-[var(--nx-accent)] font-mono">fun</span>
                <p className="text-[var(--text-muted)] mt-1">Pure functions (rules, grid_ops)</p>
              </div>
              <div>
                <span className="text-[var(--nx-accent)] font-mono">sex</span>
                <p className="text-[var(--text-muted)] mt-1">Effects (WASM exports, state)</p>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
