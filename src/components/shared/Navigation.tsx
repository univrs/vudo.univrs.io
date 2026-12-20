import ThemeToggle from './ThemeToggle';
import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useIdentity } from '../../hooks/useIdentity';

export function Navigation() {
  const location = useLocation();
  const isEditor = location.pathname === '/editor';
  const isLearn = location.pathname.startsWith('/learn');
  const isDemos = location.pathname.startsWith('/demos');
  const { nodeId, isLoading } = useIdentity();
  const [showId, setShowId] = useState(false);

  return (
    <nav className="fixed top-0 left-0 right-0 z-50 bg-[var(--bg-surface)] border-b border-[var(--border-color)]">
      <div className="max-w-7xl mx-auto px-4 h-14 flex items-center justify-between">
        {/* Left: Logo */}
        <Link to="/" aria-label="VUDO home" className="flex shrink-0 items-center gap-2 text-[var(--glow-green)] font-bold text-xl tracking-tight font-display">
          <img
            src="/sunlion-navy.webp"
            alt=""
            className="w-8 h-8 rounded-full"
          />
          <span className="hidden sm:inline">VUDO</span>
        </Link>

        {/* Center: Navigation Links (scroll sideways on phones instead of spilling off-screen) */}
        <div className="flex min-w-0 items-center gap-0 sm:gap-4 mx-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <Link
            to="/learn"
            className={`inline-flex shrink-0 items-center px-1.5 sm:px-3 py-1.5 text-sm font-medium rounded transition-colors ${
              isLearn
                ? 'text-[var(--glow-green)] bg-[var(--glow-green)]/10'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--border-color)]'
            }`}
          >
            Learn
          </Link>
          <Link
            to="/demos"
            className={`inline-flex shrink-0 items-center px-1.5 sm:px-3 py-1.5 text-sm font-medium rounded transition-colors ${
              isDemos
                ? 'text-[var(--glow-green)] bg-[var(--glow-green)]/10'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--border-color)]'
            }`}
          >
            Demos
          </Link>
          <Link
            to="/editor"
            className={`inline-flex shrink-0 items-center px-1.5 sm:px-3 py-1.5 text-sm font-medium rounded transition-colors ${
              isEditor
                ? 'text-[var(--glow-green)] bg-[var(--glow-green)]/10'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--border-color)]'
            }`}
          >
            Editor
          </Link>
          <a
            href="https://learn.univrs.io"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex shrink-0 items-center gap-1 px-1.5 sm:px-3 py-1.5 text-sm font-medium rounded transition-colors text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--border-color)]"
          >
            Docs
            <svg className="hidden sm:block w-3 h-3 opacity-50" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
            </svg>
          </a>
          <a
            href="/about.html"
            className="inline-flex shrink-0 items-center px-1.5 sm:px-3 py-1.5 text-sm font-medium rounded transition-colors text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--border-color)]"
          >
            About
          </a>
        </div>

        {/* Right: Connect */}
        <div className="flex shrink-0 items-center gap-1 sm:gap-3">
          <ThemeToggle />
          {isLoading ? (
            <span className="px-3 py-1 text-xs font-mono text-[var(--text-muted)]">
              ...
            </span>
          ) : nodeId ? (
            <button
              onClick={() => setShowId(!showId)}
              className="max-[399px]:hidden px-3 py-1 text-xs font-mono rounded border border-[var(--glow-green)]/40 text-[var(--glow-green)] hover:bg-[var(--glow-green)]/5 transition-colors flex items-center justify-center gap-2"
              title={nodeId}
              aria-label={showId ? `Node ${nodeId}` : 'Connected'}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--glow-green)] animate-pulse" />
              <span className="hidden sm:inline">{showId ? nodeId.slice(0, 8) + '...' : 'Connected'}</span>
            </button>
          ) : (
            <button className="px-3 py-1 text-xs font-medium rounded border border-[var(--glow-green)]/40 text-[var(--glow-green)] hover:text-[var(--glow-green)] hover:border-[var(--glow-green)]/60 hover:bg-[var(--glow-green)]/5 transition-colors">
              Connect
            </button>
          )}
        </div>
      </div>
    </nav>
  );
}
