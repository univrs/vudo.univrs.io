import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { VevePattern } from '../../components/VevePattern';
import { loadDemos, loadStatuses, type Demo, type DemoStatus, type DemosData } from '../../lib/demos';

const VEVES = ['spirit', 'mycelium', 'seance', 'loa', 'mitan'] as const;

function hashId(id: string): number {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h;
}

function formatDate(iso?: string): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? null
    : d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}

function Badge({ status }: { status: DemoStatus }) {
  const styles: Record<DemoStatus['state'], string> = {
    pass: 'demo-badge-pass',
    fail: 'demo-badge-fail',
    none: 'border-[var(--border-color)] text-[var(--text-muted)]',
    loading: 'border-[var(--border-color)] text-[var(--text-muted)] animate-pulse',
  };
  const label = { pass: 'pass', fail: 'fail', none: 'no runner', loading: '...' }[status.state];
  return (
    <span
      className={`shrink-0 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-sm border font-mono text-[11px] uppercase tracking-wider ${styles[status.state]}`}
    >
      {(status.state === 'pass' || status.state === 'fail') && (
        <span className="w-1.5 h-1.5 rounded-full bg-current" />
      )}
      {label}
    </span>
  );
}

/** Thumbnail if the demo ships one, else a quiet veve on the site's dark gradient. */
function Preview({ demo }: { demo: Demo }) {
  if (demo.thumb) {
    return (
      <img
        src={demo.thumb}
        alt={`${demo.title} preview`}
        loading="lazy"
        className="absolute inset-0 w-full h-full object-cover opacity-90 group-hover:opacity-100 group-hover:scale-[1.02] transition-all duration-500"
      />
    );
  }
  const veve = VEVES[hashId(demo.id) % VEVES.length];
  return (
    <div className="absolute inset-0 bg-[var(--bg-hover)]">
      <div
        className="absolute inset-0 opacity-[0.07]"
        style={{
          backgroundImage:
            'linear-gradient(var(--nx-accent) 1px, transparent 1px), linear-gradient(90deg, var(--nx-accent) 1px, transparent 1px)',
          backgroundSize: '32px 32px',
        }}
      />
      <div className="absolute inset-0 flex items-center justify-center opacity-70 group-hover:opacity-100 group-hover:scale-105 transition-all duration-500">
        <VevePattern type={veve} size={96} color="var(--nx-accent)" strokeWidth={1.2} animated={false} />
      </div>
      <span className="absolute left-4 bottom-3 font-mono text-[11px] tracking-[0.2em] uppercase text-[var(--nx-accent)]">
        {demo.id}
      </span>
    </div>
  );
}

function Meta({ label, value }: { label: string; value?: string }) {
  if (!value) return null;
  return (
    <div className="min-w-0">
      <dt className="text-[10px] tracking-[0.2em] uppercase text-[var(--text-muted)]">{label}</dt>
      <dd className="font-mono text-xs text-[var(--text-secondary)] truncate">{value}</dd>
    </div>
  );
}

function DemoCard({ demo, index }: { demo: Demo; index: number }) {
  const date = formatDate(demo.status.date);
  const body = (
    <>
      <div className="relative aspect-[16/9] overflow-hidden border-b border-[var(--border-color)]">
        <Preview demo={demo} />
        <span className="absolute right-3 top-3 px-2 py-1 rounded-sm bg-[rgb(var(--nx-ground-rgb)/0.7)] backdrop-blur-sm text-[11px] tracking-[0.15em] uppercase text-[var(--nx-accent)] opacity-0 group-hover:opacity-100 transition-opacity">
          Open →
        </span>
      </div>
      <div className="flex flex-col gap-4 p-5 md:p-6 flex-1">
        <div className="flex items-start justify-between gap-3">
          <h2 className="font-display text-xl md:text-2xl text-[var(--text-primary)] group-hover:text-[var(--nx-accent)] transition-colors">
            {demo.title}
          </h2>
          <Badge status={demo.status} />
        </div>
        {demo.summary && <p className="text-base leading-relaxed text-[var(--text-secondary)]">{demo.summary}</p>}
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
          <Meta label="Spirit" value={demo.spirit} />
          <Meta label="Phase" value={demo.phase} />
        </dl>
        {demo.rfc.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {demo.rfc.map((r) => (
              <span key={r} className="px-2 py-0.5 rounded-sm border border-[rgb(var(--nx-champagne-rgb)/0.25)] text-[11px] font-mono text-[var(--nx-accent)]">
                {r}
              </span>
            ))}
          </div>
        )}
        {demo.tags.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {demo.tags.map((t) => (
              <span key={t} className="px-2 py-0.5 rounded bg-[var(--bg-hover)] text-[var(--text-muted)] text-xs">
                {t}
              </span>
            ))}
          </div>
        )}
        <div className="mt-auto pt-3 border-t border-[var(--border-color)] font-mono text-[11px] text-[var(--text-muted)] flex flex-wrap gap-x-3 gap-y-1">
          {demo.status.detail && <span>{demo.status.detail}</span>}
          {date && (
            <span title={demo.status.dateFromPin ? 'Runner output as committed at the pinned univrs-vudo commit' : 'Runner run time'}>
              {demo.status.dateFromPin ? `as of pin · ${date}` : `ran ${date}`}
            </span>
          )}
          {demo.runner && <span className="text-[var(--text-muted)]">node {demo.runner}</span>}
        </div>
      </div>
    </>
  );
  const cls =
    'group h-full flex flex-col overflow-hidden rounded-sm border border-[var(--border-color)] bg-[var(--bg-surface)]/90 backdrop-blur-sm hover:border-[rgb(var(--nx-champagne-rgb)/0.5)] transition-all duration-300';
  return (
    <motion.div
      initial={{ y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay: index * 0.08 }}
    >
      <div className="relative h-full">
        {/* Static demos are full page loads (they live outside the SPA). */}
        {demo.spa ? (
          <Link to={demo.href} className={cls}>{body}</Link>
        ) : (
          <a href={demo.href} className={cls}>{body}</a>
        )}
        {/* A sibling of the card link, not inside it: links do not nest. */}
        {demo.source && (
          <a
            href={demo.source.href}
            data-testid="demo-source"
            className="absolute right-5 md:right-6 bottom-5 md:bottom-6 font-mono leading-4 text-[11px] tracking-[0.12em] uppercase text-[var(--nx-accent)] hover:underline underline-offset-4"
          >
            {demo.source.label} →
          </a>
        )}
      </div>
    </motion.div>
  );
}

export function Demos() {
  const [data, setData] = useState<DemosData | null>(null);

  useEffect(() => {
    let live = true;
    loadDemos().then(async (d) => {
      if (!live) return;
      setData(d);
      const statuses = await loadStatuses(d.demos, d.pin);
      if (live && Object.keys(statuses).length) {
        setData({ ...d, demos: d.demos.map((x) => (statuses[x.id] ? { ...x, status: statuses[x.id] } : x)) });
      }
    });
    return () => {
      live = false;
    };
  }, []);

  const pin = data?.pin;
  const repoUrl = pin?.repo.replace(/\.git$/, '');

  return (
    <div className="relative min-h-screen text-[var(--text-primary)] antialiased">
      <main className="relative z-10 pt-20">
        <section className="max-w-6xl mx-auto px-6 pt-12 pb-10">
          <motion.div initial={{ y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
            <p className="text-xs tracking-[0.3em] uppercase text-[var(--nx-accent)] mb-4">Primitive Spirits</p>
            <h1 className="font-display text-4xl md:text-6xl font-light text-[var(--text-primary)] mb-6">
              The <span className="text-[var(--nx-accent)]">Demos</span>
            </h1>
            <p className="text-lg md:text-xl text-[var(--text-secondary)] max-w-3xl leading-relaxed">
              Each demo is a primitive Spirit, running live in your browser on the VUDO host: the seed of the
              standard library for the Imaginarium marketplace.
              <br />
              Every one is verified by deterministic conformance tests; its badge is the last result of its headless runner.
            </p>
            <Link
              to="/play"
              className="mt-6 inline-flex items-center gap-2 px-4 py-2 rounded-sm border border-[rgb(var(--nx-champagne-rgb)/0.5)] text-[var(--nx-accent)] hover:bg-[var(--border-color)] tracking-[0.12em] uppercase text-sm transition-colors"
            >
              Play a published Spirit →
            </Link>
            {pin && (
              <p className="mt-6 font-mono text-xs text-[var(--text-muted)]">
                synced from{' '}
                <a href={`${repoUrl}/tree/${pin.commit}/demos`} className="text-[var(--nx-accent)] hover:text-[var(--nx-accent)]">
                  univrs/vudo@{pin.commit.slice(0, 7)}
                </a>{' '}
                · {formatDate(pin.commit_date)}
              </p>
            )}
          </motion.div>
        </section>

        <section className="max-w-6xl mx-auto px-6 pb-24">
          {!data ? (
            <div className="flex justify-center py-24">
              <div className="w-12 h-12 border-2 border-[rgb(var(--nx-champagne-rgb)/0.3)] border-t-[var(--nx-accent)] rounded-full animate-spin" />
            </div>
          ) : (
            <div className="grid md:grid-cols-2 gap-6 md:gap-8">
              {data.demos.map((d, i) => (
                <DemoCard key={d.id} demo={d} index={i} />
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
