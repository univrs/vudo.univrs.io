// Data for the /demos showcase.
//
// The univrs-vudo demos are synced into public/demos/ by
// scripts/sync-demos.mjs (pinned in demos.lock.json). This module reads:
//   1. /demos/_index.json   (written by the sync: pin, demo dirs, demo.json,
//                            page lede, thumbnails, whether catalog.json exists)
//   2. /demos/catalog.json  (generated upstream; preferred when present)
//   3. /demos/<id>/last-run.json  (runner status, when the catalog has none)
// Without a catalog, cards come from _index.json (demo.json, else the dir
// name and page lede). A missing file can come back from the SPA fallback as
// HTML, so every fetch checks that it really got JSON.

export type BadgeState = 'pass' | 'fail' | 'none' | 'loading';

export interface DemoStatus {
  state: BadgeState;
  /** Short summary such as "77/77 checks". */
  detail?: string;
  /** ISO date of the run, or of the pinned commit when the run has none. */
  date?: string;
  /** True when `date` is the pin's commit date, not a recorded run time. */
  dateFromPin?: boolean;
}

export interface Demo {
  id: string;
  title: string;
  summary: string;
  spirit?: string;
  phase?: string;
  rfc: string[];
  tags: string[];
  order: number;
  /** Full-page link. Static demos need the trailing slash for ../_shared/. */
  href: string;
  /** Rendered by this SPA (react-router) rather than a static page. */
  spa: boolean;
  thumb?: string | null;
  runner?: string | null;
  /** A second link shown under the card, e.g. the Spirit's DOL source. */
  source?: { href: string; label: string };
  status: DemoStatus;
}

export interface DemosPin {
  repo: string;
  commit: string;
  commit_date: string;
}

interface IndexEntry {
  id: string;
  meta: Record<string, unknown> | null;
  lede: string | null;
  thumb: string | null;
  runner: boolean;
}

interface SyncIndex extends DemosPin {
  catalog?: boolean;
  demos: IndexEntry[];
}

type Json = Record<string, unknown>;

/** Site-owned demo (not from univrs-vudo); always listed. */
const GAME_OF_LIFE: Demo = {
  id: 'game-of-life',
  title: 'Game of Life',
  summary:
    "Conway's Game of Life as a WASM module driven from the page: run, step, randomise or toggle cells on a 100×100 wrapping grid.",
  spirit: 'game-of-life',
  phase: 'Early demo',
  rfc: [],
  tags: ['wasm', 'cellular automaton'],
  order: 1000,
  href: '/demos/game-of-life',
  spa: true,
  thumb: null,
  runner: null,
  status: { state: 'none', detail: 'interactive · no conformance runner' },
};

/**
 * The principle rooms (univrs/vudo#55): signed packages on the DOLOS node
 * nexus.univrs.io, played through /play. Their DOL is univrs/dol's examples
 * at a pinned commit, byte-identical to what the packages were built from.
 */
const ROOM_AUTHOR = '126a7b4e7c4594d3d50068dabf8448e53b7c2076ba6dd114fcd06892ea0b948c';
const DOL_AT = 'https://github.com/univrs/dol/blob/9163e40c7d5009de71cb2762ccfbd9d6eb7599e5/examples';
const room = (
  n: number, id: string, title: string, summary: string, dol: string,
  more: { source?: string; tags?: string[] } = {},
): Demo => ({
  id,
  title,
  summary,
  spirit: id.replace('-', '_'),
  phase: 'Played from nexus',
  rfc: [],
  tags: more.tags ?? ['world', 'dol', 'principle', 'rule checks'],
  order: 900 + n,
  href: `/play/${ROOM_AUTHOR}/${id.replace('-', '_')}@0.1.0`,
  spa: true,
  thumb: `/rooms/${id}.webp`,
  runner: null,
  source: { href: more.source ?? `${DOL_AT}/${dol}`, label: 'Read the DOL' },
  status: { state: 'none', detail: 'signed package' },
});
export const ROOMS: Demo[] = [
  room(0, 'principle-zero', 'Principle 0', 'The only constant is natural change. One object: a thing from the front, and that thing over time from the side. Turn the room and see it.', 'zero_change.dol'),
  room(1, 'principle-one', 'Principle 1', 'A form holds while everything in it changes: sixty-four lights on the Lorenz attractor, one form that holds.', 'one_principe_lorenz.dol'),
  // Principle 2 (univrs/vudo#75), built from univrs/dol 15d66c48: restores
  // from a snapshot, so its runs can be recorded in segments.
  room(2, 'principle-two', 'Principle 2', 'Meaning manifests where life, being and change meet: four lights orbit a sun at simple ratios, each sounding a note as it crosses the top. Change its mood or retune it with the buttons in the view.', 'principle_two.dol', {
    source: 'https://github.com/univrs/dol/blob/15d66c48/worlds/apps/principle_two.dol',
    tags: ['world', 'dol', 'principle', 'sound', 'music'],
  }),
  // Principle 2's second room (univrs/vudo#74), built from univrs/dol 821ac81a.
  room(3, 'orrery-choir', 'Principle 2 · The Orrery Choir', 'Meaning manifests where life, being and change meet: bodies in four sections orbit a sun in 3D, each sounding a note and a light as it passes the front. Play it with the keys under the view.', 'orrery_choir.dol', {
    source: 'https://github.com/univrs/dol/blob/821ac81a/worlds/apps/orrery_choir.dol',
    tags: ['world', 'dol', 'principle', 'sound', 'music', '3d'],
  }),
];

const DATE_KEYS = ['ran_at', 'run_at', 'finished_at', 'generated_at', 'timestamp', 'date', 'time'];

async function fetchJson<T = Json>(url: string): Promise<T | null> {
  try {
    const r = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!r.ok || !(r.headers.get('content-type') ?? '').includes('json')) return null;
    return (await r.json()) as T;
  } catch {
    return null;
  }
}

const str = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() ? v : undefined);
const strs = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : typeof v === 'string' ? [v] : [];

function hrefFor(id: string, entry: unknown): string {
  const e = str(entry);
  if (e && /^(https?:)?\/\//.test(e)) return e;
  if (e && e.startsWith('/')) return e;
  // Accept "index.html", "cube/index.html" or "demos/cube/index.html".
  const rest = (e ?? '').replace(/^\.?\//, '').replace(/^demos\//, '').replace(new RegExp(`^${id}/`), '');
  return rest === '' || rest === 'index.html' ? `/demos/${id}/` : `/demos/${id}/${rest}`;
}

/** Normalises a runner result (last-run.json or a catalog status object). */
function statusFrom(run: Json | null | undefined, pin: DemosPin | null): DemoStatus {
  if (!run || typeof run.ok !== 'boolean') return { state: 'none', detail: 'no runner result' };
  const n = (k: string) => (typeof run[k] === 'number' ? (run[k] as number) : undefined);
  let detail: string | undefined;
  if (n('fixtures_total') !== undefined) {
    detail = `${n('fixtures_passed')}/${n('fixtures_total')} fixtures · ${n('checks_passed')}/${n('checks_total')} checks`;
  } else if (n('total') !== undefined) {
    detail = `${n('passed')}/${n('total')} checks`;
  } else if (str(run.summary)) {
    detail = str(run.summary);
  }
  const ranAt = DATE_KEYS.map((k) => str(run[k])).find((d) => d && !Number.isNaN(Date.parse(d)));
  return {
    state: run.ok ? 'pass' : 'fail',
    detail,
    date: ranAt ?? pin?.commit_date,
    dateFromPin: !ranAt && !!pin,
  };
}

function fromEntry(e: Json, fallback: IndexEntry | undefined, i: number): Omit<Demo, 'status'> | null {
  const id = str(e.id);
  if (!id) return null;
  return {
    id,
    title: str(e.title) ?? id,
    summary: str(e.summary) ?? fallback?.lede ?? '',
    spirit: str(e.spirit),
    phase: str(e.phase),
    rfc: strs(e.rfc),
    tags: strs(e.tags),
    order: typeof e.order === 'number' ? e.order : i,
    href: hrefFor(id, e.entry),
    spa: false,
    thumb: fallback?.thumb ? `/demos/${id}/${fallback.thumb}` : null,
    runner: str(e.runner) ?? (fallback?.runner ? `demos/${id}/run.mjs` : null),
  };
}

export interface DemosData {
  demos: Demo[];
  pin: DemosPin | null;
}

/** Loads the card list; statuses are filled in by `loadStatuses`. */
export async function loadDemos(): Promise<DemosData> {
  // The sync records whether catalog.json shipped, so a missing one is never
  // requested (a 404 would be a console error on the page).
  const index = await fetchJson<SyncIndex>('/demos/_index.json');
  const catalog = !index || index.catalog ? await fetchJson<Json | Json[]>('/demos/catalog.json') : null;
  const pin = index ? { repo: index.repo, commit: index.commit, commit_date: index.commit_date } : null;
  const byId = new Map((index?.demos ?? []).map((d) => [d.id, d]));
  const catEntries = Array.isArray(catalog)
    ? catalog
    : Array.isArray((catalog as Json | null)?.demos)
      ? ((catalog as Json).demos as Json[])
      : null;

  // Catalog entries first (only those whose page was synced), then any synced
  // demo the catalog does not list, from demo.json or its dir name and lede.
  const demos: Demo[] = [];
  (catEntries ?? []).forEach((e, i) => {
    const id = str(e.id) ?? '';
    if (index && !byId.has(id)) return;
    const d = fromEntry(e, byId.get(id), i);
    if (!d || demos.some((x) => x.id === d.id)) return;
    const embedded = (e.status ?? e.last_run) as Json | undefined;
    const status: DemoStatus =
      embedded && typeof embedded.ok === 'boolean' ? statusFrom(embedded, pin) : { state: 'loading' };
    demos.push({ ...d, status });
  });
  (index?.demos ?? []).forEach((d, i) => {
    if (demos.some((x) => x.id === d.id)) return;
    const e = fromEntry({ id: d.id, ...(d.meta ?? {}) }, d, 100 + i);
    if (e) demos.push({ ...e, status: { state: d.runner ? 'loading' : 'none' } });
  });
  const siteOwned = [GAME_OF_LIFE, ...ROOMS];
  const all = [...demos.filter((d) => !siteOwned.some((x) => x.id === d.id)), ...siteOwned];
  all.sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));
  return { demos: all, pin };
}

/** Fetches /demos/<id>/last-run.json for every card still loading. */
export async function loadStatuses(demos: Demo[], pin: DemosPin | null): Promise<Record<string, DemoStatus>> {
  const pending = demos.filter((d) => d.status.state === 'loading');
  const entries = await Promise.all(
    pending.map(async (d) => [d.id, statusFrom(await fetchJson(`/demos/${d.id}/last-run.json`), pin)] as const),
  );
  return Object.fromEntries(entries);
}
