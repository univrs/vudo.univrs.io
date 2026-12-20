import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';

type Tutorial = {
  id: string;
  title: string;
  description: string;
  difficulty: string;
  duration: string;
  tags: string[];
  icon: string;
  featured: boolean;
  comingSoon?: boolean;
};

const tutorials: Tutorial[] = [
  {
    id: 'crdt',
    title: 'Local-First & CRDTs',
    description: 'Learn how VUDO enables offline-first, P2P applications using Conflict-free Replicated Data Types.',
    difficulty: 'Intermediate',
    duration: '25 min',
    tags: ['CRDT', 'P2P', 'Automerge', 'Local-First'],
    icon: '🔗',
    featured: true,
  },
  {
    id: 'thermodynamic-economics',
    title: 'Thermodynamic Economics',
    description: 'Calculate EROEI, analyze network topology, and understand energy constraints in distributed systems.',
    difficulty: 'Intermediate',
    duration: '20 min',
    tags: ['EROEI', 'Small-World', 'Energy', 'WASM'],
    icon: '⚡',
    featured: true,
  },
  {
    id: 'spirit-architecture',
    title: 'Spirit Architecture',
    description: 'Follow a Spirit from DOL through the vudo CLI: build, sign, publish, then host it on nexus.univrs.io, play it verified in your browser, and grow Sprouts.',
    difficulty: 'Advanced',
    duration: '35 min',
    tags: ['Spirits', 'vudo CLI', 'Nexus', 'Sprouts'],
    icon: '🔮',
    featured: false,
  },
];

export function Learn() {
  return (
    <div className="min-h-screen bg-[var(--bg-primary)] pt-20">
      {/* Header */}
      <section className="max-w-6xl mx-auto px-6 py-12">
        <motion.div
          initial={{ y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
        >
          <h1 className="text-4xl md:text-5xl font-bold text-[var(--text-primary)] mb-4">
            Learn <span className="text-[var(--nx-accent)]">VUDO</span>
          </h1>
          <p className="text-lg text-[var(--text-secondary)] max-w-2xl">
            Interactive tutorials built around DOL schemas, Rust and WASM.
            Build real Spirits while learning thermodynamic economics and network theory.
          </p>
        </motion.div>
      </section>

      {/* Tutorial Grid */}
      <section className="max-w-6xl mx-auto px-6 pb-20">
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {tutorials.map((tutorial, index) => (
            <motion.div
              key={tutorial.id}
              initial={{ y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: index * 0.1 }}
            >
              {tutorial.comingSoon ? (
                <div className="h-full p-6 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] opacity-60">
                  <TutorialCardContent tutorial={tutorial} />
                  <div className="mt-4 inline-block px-3 py-1 rounded-full bg-[var(--bg-hover)] text-[var(--text-muted)] text-xs">
                    Coming Soon
                  </div>
                </div>
              ) : (
                <Link
                  to={`/learn/${tutorial.id}`}
                  className="block h-full p-6 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] hover:border-[rgb(var(--nx-champagne-rgb)/0.5)] transition-all duration-300 group"
                >
                  <TutorialCardContent tutorial={tutorial} />
                  <div className="mt-4 text-[var(--nx-accent)] text-sm group-hover:translate-x-1 transition-transform">
                    Start Tutorial →
                  </div>
                </Link>
              )}
            </motion.div>
          ))}
        </div>
      </section>

      {/* Pipeline Diagram */}
      <section className="max-w-6xl mx-auto px-6 pb-20">
        <motion.div
          initial={false}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.5, delay: 0.3 }}
          className="p-8 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)]"
        >
          <h2 className="text-2xl font-bold text-[var(--text-primary)] mb-2">The Spirit Pipeline</h2>
          <p className="text-sm text-[var(--text-muted)] mb-6">
            Live today: DOL compiles straight to WASM, <code>vudo publish</code> signs it, and nexus.univrs.io hosts it.{' '}
            <Link to="/learn/spirit-architecture" className="text-[var(--nx-accent)] hover:underline">Walk through it →</Link>
          </p>
          <div className="flex flex-col md:flex-row items-center justify-between gap-4 text-center">
            <PipelineStep icon="📜" label="DOL Source" sublabel="main.dol / world.dol" />
            <Arrow />
            <PipelineStep icon="📦" label="WASM Module" sublabel="vudo build, no Rust step" />
            <Arrow />
            <PipelineStep icon="✍️" label="Signed Package" sublabel="vudo publish, Ed25519" />
            <Arrow />
            <PipelineStep icon="🍄" label="Nexus Mesh" sublabel="nexus.univrs.io" />
            <Arrow />
            <PipelineStep icon="🌐" label="Browser/Node" sublabel="/play · vudo summon" />
          </div>
        </motion.div>
      </section>
    </div>
  );
}

function TutorialCardContent({ tutorial }: { tutorial: typeof tutorials[0] }) {
  return (
    <>
      <div className="flex items-start justify-between mb-4">
        <span className="text-3xl">{tutorial.icon}</span>
        {tutorial.featured && (
          <span className="px-2 py-1 rounded-full bg-[var(--bg-hover)] text-[var(--nx-accent)] text-xs font-medium">
            Featured
          </span>
        )}
      </div>
      <h3 className="text-xl font-semibold text-[var(--text-primary)] mb-2">
        {tutorial.title}
      </h3>
      <p className="text-sm text-[var(--text-secondary)] mb-4">
        {tutorial.description}
      </p>
      <div className="flex items-center gap-4 text-xs text-[var(--text-muted)]">
        <span>{tutorial.difficulty}</span>
        <span>•</span>
        <span>{tutorial.duration}</span>
      </div>
      <div className="flex flex-wrap gap-2 mt-3">
        {tutorial.tags.map(tag => (
          <span key={tag} className="px-2 py-0.5 rounded bg-[var(--bg-hover)] text-[var(--text-muted)] text-xs">
            {tag}
          </span>
        ))}
      </div>
    </>
  );
}

function PipelineStep({ icon, label, sublabel }: { icon: string; label: string; sublabel: string }) {
  return (
    <div className="flex flex-col items-center">
      <span className="text-3xl mb-2">{icon}</span>
      <span className="text-[var(--text-primary)] font-medium">{label}</span>
      <span className="text-xs text-[var(--text-muted)]">{sublabel}</span>
    </div>
  );
}

function Arrow() {
  return (
    <span className="text-[var(--nx-accent)] text-2xl hidden md:block">→</span>
  );
}
