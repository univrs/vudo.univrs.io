// /play: fetch a published Spirit from a DOLOS node, verify it in the browser,
// and play it on the shared world host (RFC 0004 D4c).
//
//   /play                              paste a hash or name; packages announced on the node
//   /play/<64-hex>                     by content hash
//   /play/<author>/<name>@<version>    by name (resolved via the node, cached per session)
//   ?node=<url>                        another node: the default one or a loopback address only
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  HASH_RE, NexusError, fetchPackage, listAnnounced, nodeFromSearch, resolveName, splitSpec,
  type Announced,
} from '../../lib/play/nexus';
import { verifyPackage, versionString, type Verification } from '../../lib/play/verify-package.js';
import { WorldPlayer } from './WorldPlayer';

type Target = { kind: 'hash'; hash: string } | { kind: 'name'; name: string } | { kind: 'bad'; why: string } | null;

type Phase =
  | { phase: 'idle' }
  | { phase: 'loading'; step: string }
  | { phase: 'error'; err: NexusError | Error; retry: boolean }
  | { phase: 'done'; v: Verification; hash: string };

function useTarget(): Target {
  const { hash, author, spec } = useParams();
  return useMemo(() => {
    if (author !== undefined && spec !== undefined) {
      const s = splitSpec(spec);
      if (!/^[0-9a-fA-F]{64}$/.test(author) || !s) return { kind: 'bad', why: 'A Spirit name looks like <author key, 64 hex>/<name>@<version>.' };
      return { kind: 'name', name: `${author.toLowerCase()}/${s.name}@${s.version}` };
    }
    if (hash !== undefined) {
      const h = hash.toLowerCase();
      return HASH_RE.test(h) ? { kind: 'hash', hash: h } : { kind: 'bad', why: 'A package hash is 64 hex characters (SHA-256 of the package bytes).' };
    }
    return null;
  }, [hash, author, spec]);
}

export function Play() {
  const target = useTarget();
  const location = useLocation();
  const { node, custom, rejected } = useMemo(() => nodeFromSearch(location.search), [location.search]);
  const [st, setSt] = useState<Phase>({ phase: 'idle' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!target || target.kind === 'bad') {
      setSt({ phase: 'idle' });
      return;
    }
    let live = true;
    (async () => {
      let hash: string;
      let expectName: string | null = null;
      if (target.kind === 'name') {
        setSt({ phase: 'loading', step: `resolving ${target.name}` });
        const r = await resolveName(node, target.name);
        hash = r.hash;
        expectName = target.name;
      } else {
        hash = target.hash;
      }
      if (!live) return;
      setSt({ phase: 'loading', step: `fetching package ${hash.slice(0, 12)}…` });
      const bytes = await fetchPackage(node, hash);
      if (!live) return;
      setSt({ phase: 'loading', step: 'verifying signatures' });
      const v = await verifyPackage(bytes, { expectHash: hash, expectName });
      if (live) setSt({ phase: 'done', v, hash });
    })().catch((err) => {
      if (live) setSt({ phase: 'error', err, retry: err instanceof NexusError && (err.kind === 'rate_limited' || err.kind === 'unreachable' || err.kind === 'server') });
    });
    return () => {
      live = false;
    };
  }, [target, node, attempt]);

  return (
    <div className="relative min-h-screen text-[var(--text-primary)] antialiased">
      <main className="relative z-10 pt-20">
        <section className="max-w-7xl mx-auto px-6 pt-10 pb-6">
          <p className="text-xs tracking-[0.3em] uppercase text-[var(--nx-accent)] mb-3">
            <Link to="/demos" className="hover:text-[var(--nx-accent)]">Demos</Link> / Play
          </p>
          <h1 className="font-display text-3xl md:text-5xl font-light mb-4">
            Play a <span className="text-[var(--nx-accent)]">published Spirit</span>
          </h1>
          <p className="text-lg text-[var(--text-secondary)] max-w-3xl leading-relaxed">
            Spirits published to the mesh are fetched by content hash or name, checked in your browser (package hash, the author's
            Ed25519 signatures over the manifest and the WASM) and only then run on the VUDO world host. Or{' '}
            <Link to="/play/editor" className="text-[var(--nx-accent)] hover:underline" data-testid="play-editor-link">write a world in DOL</Link> and play it here.
          </p>
          <p className="mt-3 font-mono text-xs text-[var(--text-muted)]">
            node <span className={custom ? 'text-[var(--nx-accent)]' : ''}>{node}</span>
            {custom && ' (custom, loopback)'}
            {rejected && <span className="text-[var(--nx-err)]"> · ignored ?node={rejected}: only the default node or a loopback address</span>}
          </p>
        </section>

        <section className="max-w-7xl mx-auto px-6 pb-24">
          {!target && <Landing node={node} search={location.search} />}
          {target?.kind === 'bad' && <Notice title="That is not a Spirit address" body={target.why} search={location.search} />}
          {st.phase === 'loading' && (
            <div className="flex items-center gap-4 py-16 text-[var(--text-secondary)]" data-testid="play-loading">
              <div className="w-8 h-8 border-2 border-[rgb(var(--nx-champagne-rgb)/0.3)] border-t-[var(--nx-accent)] rounded-full animate-spin" />
              {st.step}
            </div>
          )}
          {st.phase === 'error' && <ErrorState err={st.err} retry={st.retry ? () => setAttempt((n) => n + 1) : undefined} search={location.search} />}
          {st.phase === 'done' && <Verified v={st.v} hash={st.hash} />}
        </section>
      </main>
    </div>
  );
}

// ---------------------------------------------------------------------------

function Landing({ node, search }: { node: string; search: string }) {
  const navigate = useNavigate();
  const [input, setInput] = useState('');
  const [bad, setBad] = useState<string | null>(null);
  const [list, setList] = useState<Announced[] | null>(null);
  const [listErr, setListErr] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    listAnnounced(node)
      .then((l) => live && setList(l))
      .catch((e) => live && setListErr(e instanceof NexusError && e.kind === 'rate_limited' ? 'The node is busy; try again in a moment.' : `Could not list packages: ${e.message}`));
    return () => {
      live = false;
    };
  }, [node]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const s = input.trim().replace(/^.*\/play\//, '');
    if (HASH_RE.test(s.toLowerCase())) return navigate(`/play/${s.toLowerCase()}${search}`);
    const m = /^([0-9a-fA-F]{64})\/(.+@.+)$/.exec(s);
    if (m && splitSpec(m[2])) return navigate(`/play/${m[1].toLowerCase()}/${m[2]}${search}`);
    setBad('Paste a 64-hex package hash or author/name@version.');
  };

  return (
    <div className="grid gap-8">
      <form onSubmit={submit} className="flex flex-col sm:flex-row gap-3 max-w-3xl">
        <input
          value={input}
          onChange={(e) => {
            setInput(e.target.value);
            setBad(null);
          }}
          placeholder="package hash, or author/name@version"
          aria-label="Package hash or Spirit name"
          className="flex-1 min-w-0 px-3 py-2 rounded-sm bg-[var(--bg-surface)] border border-[var(--border-color)] font-mono text-sm text-[var(--text-primary)] focus:outline-none focus:border-[rgb(var(--nx-champagne-rgb)/0.6)]"
        />
        <button type="submit" className="px-5 py-2 rounded-sm border border-[rgb(var(--nx-champagne-rgb)/0.6)] text-[var(--nx-accent)] hover:bg-[var(--border-color)] tracking-[0.15em] uppercase text-sm">
          Play
        </button>
      </form>
      {bad && <p className="text-[var(--nx-err)] -mt-5">{bad}</p>}

      <div>
        <h2 className="font-display text-xl mb-3 text-[var(--text-primary)]">Announced on the mesh</h2>
        {listErr && <p className="text-[var(--text-muted)]">{listErr}</p>}
        {!listErr && list === null && <p className="text-[var(--text-muted)]">listening…</p>}
        {list?.length === 0 && (
          <p className="text-[var(--text-secondary)] max-w-3xl" data-testid="play-empty">
            No Spirits have been announced on this node yet. Publish one with <code className="font-mono text-sm">vudo publish</code>, then
            open <code className="font-mono text-sm">/play/&lt;hash&gt;</code>. Meanwhile, the <Link to="/demos" className="text-[var(--nx-accent)]">demos</Link> run
            the same host.
          </p>
        )}
        {list && list.length > 0 && (
          <ul className="grid md:grid-cols-2 gap-3">
            {list.map((p) => (
              <li key={p.hash}>
                <Link
                  to={`/play/${p.hash}${search}`}
                  className="block p-4 rounded-sm border border-[var(--border-color)] bg-[var(--bg-surface)]/85 hover:border-[rgb(var(--nx-champagne-rgb)/0.5)] transition-colors"
                >
                  <span className="font-display text-lg text-[var(--text-primary)]">{p.name}</span>{' '}
                  <span className="font-mono text-xs text-[var(--text-muted)]">@{p.version}</span>
                  <span className="block font-mono text-[11px] text-[var(--text-muted)] truncate">
                    {p.hash} · {p.size.toLocaleString()} B · by {p.author.slice(0, 12)}…
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function Notice({ title, body, search, children }: { title: string; body: string; search: string; children?: React.ReactNode }) {
  return (
    <div className="max-w-2xl py-10" data-testid="play-notice">
      <h2 className="font-display text-2xl text-[var(--nx-accent)] mb-3">{title}</h2>
      <p className="text-lg text-[var(--text-secondary)] leading-relaxed">{body}</p>
      <div className="mt-6 flex flex-wrap gap-3">
        {children}
        <Link to={`/play${search}`} className="px-4 py-2 rounded-sm border border-[var(--border-color)] text-[var(--text-secondary)] hover:border-[rgb(var(--nx-champagne-rgb)/0.5)]">
          Browse published Spirits
        </Link>
      </div>
    </div>
  );
}

function ErrorState({ err, retry, search }: { err: Error; retry?: () => void; search: string }) {
  const k = err instanceof NexusError ? err.kind : 'server';
  const copy: Record<string, [string, string]> = {
    not_found: ['This Spirit is not here', 'The node has no package or name record for that address. It may not be published yet, or it lives on another node.'],
    rate_limited: ['The node needs a breath', `Too many requests in a short time (429).${err instanceof NexusError && err.retryAfter ? ` Try again in ${err.retryAfter} s.` : ' Try again in a moment.'}`],
    bad_request: ['The node did not understand that name', err.message],
    unreachable: ['The node is out of reach', `${err.message}. Check your connection, or try again shortly.`],
    server: ['The node had a problem', err.message],
  };
  const [title, body] = copy[k] ?? copy.server;
  return (
    <div data-testid={`play-error-${k}`}>
      <Notice title={title} body={body} search={search}>
        {retry && (
          <button type="button" onClick={retry} className="px-4 py-2 rounded-sm border border-[rgb(var(--nx-champagne-rgb)/0.6)] text-[var(--nx-accent)] hover:bg-[var(--border-color)]">
            Try again
          </button>
        )}
      </Notice>
    </div>
  );
}

// ---------------------------------------------------------------------------

/** A thumbnail is shown only from https: or this site (signed, but still a URL). */
function safeThumb(t: string | null): string | null {
  if (!t) return null;
  if (t.startsWith('/') && !t.startsWith('//')) return t;
  try {
    return new URL(t).protocol === 'https:' ? t : null;
  } catch {
    return null;
  }
}

function Verified({ v, hash }: { v: Verification; hash: string }) {
  const m = v.manifest;
  const p = m?.presentation;
  // An unverified package's thumbnail is an unsigned URL: never load it.
  const thumb = v.verified ? safeThumb(p?.thumbnail ?? null) : null;
  return (
    <div className="grid gap-6">
      <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,420px)] items-start">
        <div className="flex gap-5 min-w-0">
          {thumb && (
            <img src={thumb} alt="" referrerPolicy="no-referrer" className="hidden sm:block w-40 aspect-video object-cover rounded-sm border border-[var(--border-color)]" />
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-3 mb-2">
              <h2 className="font-display text-2xl md:text-3xl text-[var(--text-primary)]">{m?.name ?? 'unknown package'}</h2>
              {m && <span className="font-mono text-sm text-[var(--text-muted)]">v{versionString(m.version)}</span>}
              <span
                data-testid="play-badge"
                data-verified={String(v.verified)}
                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-sm border font-mono text-[11px] uppercase tracking-wider ${v.verified ? 'demo-badge-pass' : 'demo-badge-fail'}`}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-current" />
                {v.verified ? 'verified' : 'unverified'}
              </span>
            </div>
            {(p?.summary || m?.description) && <p className="text-lg text-[var(--text-secondary)] leading-relaxed">{p?.summary ?? m?.description}</p>}
            {p && p.tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-3">
                {p.tags.map((t) => (
                  <span key={t} className="px-2 py-0.5 rounded bg-[var(--bg-hover)] text-[var(--text-muted)] text-xs">
                    {t}
                  </span>
                ))}
              </div>
            )}
            <dl className="mt-4 grid gap-1 font-mono text-[11px] text-[var(--text-muted)]">
              <div className="truncate">
                <dt className="inline text-[var(--nx-accent)]">package </dt>
                <dd className="inline" data-testid="play-package-hash">{hash}</dd>
              </div>
              {m && (
                <div className="truncate">
                  <dt className="inline text-[var(--nx-accent)]">author </dt>
                  <dd className="inline">{m.author}</dd>
                </div>
              )}
              {v.wasmSha256 && (
                <div className="truncate">
                  <dt className="inline text-[var(--nx-accent)]">wasm </dt>
                  <dd className="inline">sha256 {v.wasmSha256} · {v.wasm?.length.toLocaleString()} B</dd>
                </div>
              )}
              {m?.abi && (
                <div>
                  <dt className="inline text-[var(--nx-accent)]">abi </dt>
                  <dd className="inline">
                    {m.abi}
                    {m.world && ` · ${m.world.fixed_hz} Hz · exports ${m.world.exports.join(', ') || '-'}`}
                  </dd>
                </div>
              )}
              {m && m.capabilities.length > 0 && (
                <div>
                  <dt className="inline text-[var(--nx-accent)]">capabilities </dt>
                  <dd className="inline">{m.capabilities.join(', ')}</dd>
                </div>
              )}
            </dl>
          </div>
        </div>

        <section className="rounded-sm border border-[var(--border-color)] bg-[var(--bg-surface)]/85 backdrop-blur-sm p-4" data-testid="play-checks">
          <h3 className="font-display text-sm tracking-[0.2em] uppercase text-[var(--nx-accent)] mb-3">Verification · in this browser</h3>
          <ul className="grid gap-2">
            {v.checks.map((c) => (
              <li key={c.id} data-check={c.id} data-ok={String(c.ok)} className="grid grid-cols-[18px_minmax(0,1fr)] gap-2 text-sm">
                <span className={c.ok ? 'text-[var(--nx-ok)]' : 'text-[var(--nx-err)]'}>{c.ok ? '✓' : '✗'}</span>
                <span className="min-w-0">
                  <span className="text-[var(--text-primary)]">{c.label}</span>
                  <span className="block font-mono text-[11px] text-[var(--text-muted)] break-all">{c.detail}</span>
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[11px] text-[var(--text-muted)]">Ed25519 via {v.ed25519 === 'webcrypto' ? 'WebCrypto' : '@noble/ed25519'}</p>
        </section>
      </div>

      {v.ok && v.wasm && m && v.wasmSha256 ? (
        <WorldPlayer wasm={v.wasm} wasmSha256={v.wasmSha256} manifest={m} />
      ) : (
        <div className="rounded-sm border border-[rgb(var(--nx-err-rgb)/0.5)] bg-[rgb(var(--nx-err-rgb)/0.05)] p-5 max-w-3xl" data-testid="play-refused">
          <h3 className="font-display text-lg text-[var(--nx-err)] mb-1">Not running this package</h3>
          <p className="text-[var(--text-secondary)]">
            {!v.verified
              ? 'It failed verification, so it may have been altered after its author signed it. Only packages whose hash and both signatures check out are run.'
              : 'It is verified, but it is not a world Spirit (abi "vudo_world_v1"). /play runs world Spirits; one-shot Spirits run on nodes.'}
          </p>
        </div>
      )}
    </div>
  );
}
