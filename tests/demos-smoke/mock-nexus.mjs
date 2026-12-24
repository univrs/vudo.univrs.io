// A local stand-in for a DOLOS node's public package read API (RFC 0004 C3),
// serving the Rust-generated fixtures in tests/play-verify/fixtures/. Used by
// smoke.mjs so CI never talks to nexus.univrs.io.
//
//   GET /api/packages/<hash>          fixture bytes; 404 unknown; 429 for RATE_LIMITED_HASH
//   GET /api/packages/resolve?name=   {name, hash, providers}; 404 unknown; 400 malformed
//   GET /api/packages/announced       the fixtures as CatalogEntry
// CORS: Access-Control-Allow-Origin echoes the origin (preview or SMOKE_BASE_URL).
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const fixtures = resolve(dirname(fileURLToPath(import.meta.url)), '../play-verify/fixtures');
const sha256 = (b) => createHash('sha256').update(b).digest('hex');

export const RATE_LIMITED_HASH = 'f'.repeat(64);
export const MISSING_HASH = '0'.repeat(64);

export async function startMockNexus() {
  const index = JSON.parse(readFileSync(join(fixtures, 'packages.json'), 'utf8'));
  /** @type {Map<string, {bytes: Buffer, name: string}>} */
  const packages = new Map();
  for (const p of index) packages.set(p.package_sha256, { bytes: readFileSync(join(fixtures, p.file)), name: p.name });
  const world = index.find((p) => p.abi === 'vudo_world_v1');
  const legacy = index.find((p) => p.abi === null);
  // The principle rooms (DOL 0.9.0 worlds with dol_rule.* exports).
  const rooms = index.filter((p) => p.file.startsWith('world-principle-'));

  // A relay-tampered copy of the world package: one signed field changed.
  // Its address is the SHA-256 of the altered bytes, so only the manifest
  // signature can catch it.
  const tamperedBytes = Buffer.from(
    readFileSync(join(fixtures, world.file), 'utf8').replace('"A cube that ticks at 60 Hz and moves on WASD"', '"A cube that ticks at 60 Hz and pays you credits"'),
  );
  const tampered = sha256(tamperedBytes);
  packages.set(tampered, { bytes: tamperedBytes, name: world.name });

  const counts = { resolve: 0, package: 0, announced: 0 };
  const server = createServer((req, res) => {
    const origin = req.headers.origin;
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    }
    const json = (status, body, extra = {}) => {
      res.writeHead(status, { 'Content-Type': 'application/json', ...extra });
      res.end(JSON.stringify(body));
    };
    const url = new URL(req.url, 'http://mock');
    if (req.method === 'OPTIONS') return res.writeHead(204).end();
    if (req.method !== 'GET') return json(405, { error: 'method not allowed' });
    if (url.pathname === '/api/packages/announced') {
      counts.announced++;
      return json(200, index.map((p) => {
        const [author, rest] = p.name.split('/');
        const at = rest.lastIndexOf('@');
        return { hash: p.package_sha256, name: rest.slice(0, at), version: rest.slice(at + 1), author, size: packages.get(p.package_sha256).bytes.length, providers: ['12D3KooWMock'] };
      }));
    }
    if (url.pathname === '/api/packages/resolve') {
      counts.resolve++;
      const name = url.searchParams.get('name') ?? '';
      if (!/^[0-9a-f]{64}\/[^/]+@.+$/i.test(name)) return json(400, { error: `not a Spirit name \`author/name@version\`: ${name}` });
      const slash = name.indexOf('/');
      const want = name.slice(0, slash).toLowerCase() + name.slice(slash); // the node lowercases the author only
      const hit = index.find((p) => p.name === want);
      return hit ? json(200, { name, hash: hit.package_sha256, providers: ['12D3KooWMock'] }) : json(404, { error: `no name record for ${name}` });
    }
    const m = /^\/api\/packages\/([0-9a-f]{64})$/.exec(url.pathname);
    if (m) {
      counts.package++;
      if (m[1] === RATE_LIMITED_HASH) return json(429, { error: 'rate limited' }, { 'Retry-After': '3' });
      const p = packages.get(m[1]);
      if (!p) return json(404, { error: `package ${m[1]} not found` });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(p.bytes);
    }
    json(404, { error: 'no route' });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${server.address().port}`;
  return {
    url,
    counts,
    world,
    legacy,
    rooms,
    tampered,
    close: () => new Promise((r) => server.close(r)),
  };
}
