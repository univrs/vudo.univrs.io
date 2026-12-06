// Client for a DOLOS node's public package read API (RFC 0004 C3).
//
//   GET /api/packages/<64-hex>                     raw SignedPackage bytes (404 if not on this node)
//   GET /api/packages/resolve?name=author/name@ver {name, hash, providers} (400 malformed, 404)
//   GET /api/packages/announced                    [{hash, name, version, author, size, providers}]
//
// Rate limits answer 429 (resolve: 1 r/s per client, burst 5), so resolve
// results are cached in sessionStorage. Packages are content-addressed and
// cached in memory for the session.

/** Build-time override: VITE_NEXUS_URL. */
export const DEFAULT_NODE =
  (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_NEXUS_URL ?? 'https://nexus.univrs.io';

/**
 * The node to read from. `?node=<url>` may only point at the default node or
 * at a loopback address (local `vudo serve`, a dev node, the CI mock), so a
 * shared link cannot make this site present packages from an arbitrary host.
 */
export function nodeFromSearch(search: string): { node: string; custom: boolean; rejected?: string } {
  const raw = new URLSearchParams(search).get('node');
  if (!raw) return { node: DEFAULT_NODE, custom: false };
  try {
    const u = new URL(raw);
    const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname) && (u.protocol === 'http:' || u.protocol === 'https:');
    const base = u.origin;
    if (base === new URL(DEFAULT_NODE).origin) return { node: base, custom: false };
    if (loopback) return { node: base, custom: true };
  } catch {
    /* fall through */
  }
  return { node: DEFAULT_NODE, custom: false, rejected: raw };
}

export const HASH_RE = /^[0-9a-f]{64}$/;

export type NexusErrorKind = 'not_found' | 'rate_limited' | 'bad_request' | 'unreachable' | 'server';

export class NexusError extends Error {
  constructor(
    public kind: NexusErrorKind,
    message: string,
    public status?: number,
    public retryAfter?: number,
  ) {
    super(message);
  }
}

async function get(url: string): Promise<Response> {
  let r: Response;
  try {
    r = await fetch(url, { headers: { Accept: 'application/json' } });
  } catch (e) {
    throw new NexusError('unreachable', `could not reach ${new URL(url).host} (${e instanceof Error ? e.message : e})`);
  }
  if (r.ok) return r;
  let detail = '';
  try {
    const body = await r.text();
    try {
      const j = JSON.parse(body);
      detail = typeof j?.error === 'string' ? j.error : typeof j?.message === 'string' ? j.message : '';
    } catch {
      detail = body.length < 200 ? body.trim() : '';
    }
  } catch {
    /* no body */
  }
  const ra = Number(r.headers.get('retry-after'));
  if (r.status === 404) throw new NexusError('not_found', detail || 'not found on this node', 404);
  if (r.status === 429) throw new NexusError('rate_limited', 'the node is rate-limiting requests', 429, Number.isFinite(ra) && ra > 0 ? ra : undefined);
  if (r.status === 400) throw new NexusError('bad_request', detail || 'malformed request', 400);
  throw new NexusError('server', `${r.status} ${detail || r.statusText}`.trim(), r.status);
}

const packageCache = new Map<string, Uint8Array>();

/** The exact bytes the node serves for `hash`. Verification is the caller's job. */
export async function fetchPackage(node: string, hash: string): Promise<Uint8Array> {
  const key = `${node} ${hash}`;
  const hit = packageCache.get(key);
  if (hit) return hit;
  const r = await get(`${node}/api/packages/${hash}`);
  const bytes = new Uint8Array(await r.arrayBuffer());
  packageCache.set(key, bytes);
  return bytes;
}

export interface Resolved {
  name: string;
  hash: string;
  providers: string[];
}

const RESOLVE_TTL_MS = 10 * 60 * 1000;

/** `author/name@version` -> hash, cached per node in sessionStorage. */
export async function resolveName(node: string, name: string): Promise<Resolved & { cached: boolean }> {
  const key = `vudo.play.resolve ${node} ${name}`;
  try {
    const c = JSON.parse(sessionStorage.getItem(key) ?? 'null');
    if (c && typeof c.hash === 'string' && HASH_RE.test(c.hash) && Date.now() - c.at < RESOLVE_TTL_MS) {
      return { name: c.name, hash: c.hash, providers: c.providers ?? [], cached: true };
    }
  } catch {
    /* storage unavailable or corrupt: resolve again */
  }
  const r = await get(`${node}/api/packages/resolve?name=${encodeURIComponent(name)}`);
  const j = await r.json();
  if (typeof j?.hash !== 'string' || !HASH_RE.test(j.hash)) throw new NexusError('server', 'resolve answered without a content hash');
  const out: Resolved = { name: String(j.name ?? name), hash: j.hash, providers: Array.isArray(j.providers) ? j.providers : [] };
  try {
    sessionStorage.setItem(key, JSON.stringify({ ...out, at: Date.now() }));
  } catch {
    /* quota or privacy mode */
  }
  return { ...out, cached: false };
}

export interface Announced {
  hash: string;
  name: string;
  version: string;
  author: string;
  size: number;
  providers?: string[];
}

/** Packages announced on the mesh (C3 `/api/packages/announced`). */
export async function listAnnounced(node: string): Promise<Announced[]> {
  const r = await get(`${node}/api/packages/announced`);
  const j = await r.json();
  if (!Array.isArray(j)) return [];
  return j.filter((x) => x && typeof x.hash === 'string' && HASH_RE.test(x.hash));
}

/** Splits `name@version` on the last `@` (the node's NameRef rule). */
export function splitSpec(spec: string): { name: string; version: string } | null {
  const at = spec.lastIndexOf('@');
  if (at <= 0 || at === spec.length - 1) return null;
  return { name: spec.slice(0, at), version: spec.slice(at + 1) };
}
