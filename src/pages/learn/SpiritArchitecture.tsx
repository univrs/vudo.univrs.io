import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import helloSpiritDol from '../../dol-examples/learn-spirit-hello.dol?raw';
import sproutWorldDol from '../../dol-examples/learn-spirit-sprout-world.dol?raw';
import { DOL_VERSION } from '../../lib/dol-version';

// Every fact on this page is checked against code on main (univrs/vudo,
// univrs/dol, univrs/network, imagine) or the live mesh on 2026-12-06;
// identity (Sections 6-7) follows RFC 0005 0.1.3 and the dol identity guide (2026-12-07).
// Commands come from univrs/vudo docs/tutorials, which were run verbatim.

type Section = 'spirit' | 'dol' | 'build' | 'publish' | 'nexus' | 'sprouts' | 'gaps';

const TABS: { key: Section; label: string }[] = [
  { key: 'spirit', label: '1. What is a Spirit' },
  { key: 'dol', label: '2. Write it in DOL' },
  { key: 'build', label: '3. Build & Test' },
  { key: 'publish', label: '4. Sign & Publish' },
  { key: 'nexus', label: '5. Hosting on Nexus' },
  { key: 'sprouts', label: '6. Sprouts' },
  { key: 'gaps', label: '7. Not Yet' },
];

// Packages announced by nexus.univrs.io (GET /api/packages, 2026-12-06).
const LIVE_PACKAGES = [
  { name: 'hello-dol', version: '0.2.0', hash: 'c0e6d2699ca2e4a9b4cc8c2c69e895bac2ae20e0d9b6fb577b53fc9d61f3fa93', note: 'A world written only in DOL, SHA-256 state hash included' },
  { name: 'cube', version: '0.1.1', hash: '7f67e09bd228cda6011d67162c2e79fe36e45309b9fd8b5214771cf31f862f93', note: 'The world template: world.dol + Rust behaviour' },
  { name: 'first-world', version: '0.1.0', hash: 'f94002adf31353795101f5eae08ca1d224255a7012eecfc7dcbe48b47a2e40f9', note: 'Published by following the vudo tutorials' },
  { name: 'sprout', version: '0.1.0', hash: '098e816f8e6389138ac3c1c4d9926e009337e73dbb0e8116c1a3f983b09bb800', note: 'The seeded growth world behind imagine.univrs.io (Section 6)' },
];

export function SpiritArchitecture() {
  const [active, setActive] = useState<Section>('spirit');
  const next = (s: Section) => () => { setActive(s); window.scrollTo({ top: 0, behavior: 'smooth' }); };

  return (
    <div className="min-h-screen bg-[var(--bg-primary)] pt-20">
      <section className="max-w-5xl mx-auto px-6 py-8">
        <Link to="/learn" className="text-[var(--text-muted)] hover:text-[var(--nx-accent)] text-sm mb-4 inline-block">
          ← Back to Learn
        </Link>
        <motion.div initial={{ y: 20 }} animate={{ opacity: 1, y: 0 }}>
          <div className="flex items-center gap-3 mb-4">
            <span className="text-4xl">🔮</span>
            <h1 className="text-3xl md:text-4xl font-bold text-[var(--text-primary)]">Spirit Architecture</h1>
          </div>
          <p className="text-[var(--text-secondary)] max-w-2xl">
            Follow a Spirit from a <code>.dol</code> file through the <code>vudo</code> CLI: build it, sign it,
            publish it to the mesh at nexus.univrs.io, then watch it run in your browser or on a node.
            Every step runs today. Section 7 lists what is still missing.
          </p>
          <div className="mt-4 inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[var(--bg-hover)] text-[var(--nx-accent)] text-sm">
            <span className="w-2 h-2 rounded-full bg-[var(--nx-ink)]" />
            Live on nexus.univrs.io · DOL 0.8.3 · checked 2026-12-07
          </div>
        </motion.div>
      </section>

      <section className="max-w-5xl mx-auto px-6">
        <div className="flex gap-1 p-1 bg-[var(--bg-surface)] rounded-lg border border-[var(--border-color)] inline-flex flex-wrap">
          {TABS.map(({ key, label }) => (
            <button
              key={key}
              data-testid="spirit-tab"
              onClick={() => setActive(key)}
              className={`px-4 py-2 rounded-md text-sm font-medium transition-all ${
                active === key ? 'bg-[var(--bg-hover)] text-[var(--nx-accent)]' : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </section>

      <section className="max-w-5xl mx-auto px-6 py-8" data-testid="spirit-section">
        {active === 'spirit' && <SpiritSection onNext={next('dol')} />}
        {active === 'dol' && <DOLSection onNext={next('build')} />}
        {active === 'build' && <BuildSection onNext={next('publish')} />}
        {active === 'publish' && <PublishSection onNext={next('nexus')} />}
        {active === 'nexus' && <NexusSection onNext={next('sprouts')} />}
        {active === 'sprouts' && <SproutsSection onNext={next('gaps')} />}
        {active === 'gaps' && <GapsSection />}
      </section>
    </div>
  );
}

// ============================================================================
// 1. What is a Spirit
// ============================================================================

function SpiritSection({ onNext }: { onNext: () => void }) {
  return (
    <motion.div initial={false} animate={{ opacity: 1 }} className="space-y-8">
      <div>
        <h2 className="text-2xl font-bold text-[var(--text-primary)]">A Spirit is a signed WebAssembly package</h2>
        <p className="text-[var(--text-secondary)] mt-3">
          A Spirit is a WebAssembly module plus a <strong>manifest</strong>. The manifest gives its name,
          version, author, the capabilities it asks for, and its resource budget. The author signs both
          parts with an Ed25519 key. The package is then addressed two ways:
        </p>
        <ul className="list-disc pl-6 mt-3 space-y-1 text-[var(--text-secondary)]">
          <li><strong>By content:</strong> the SHA-256 of the exact package bytes. It names one build forever.</li>
          <li><strong>By name:</strong> <code>author/name@version</code>, where <code>author</code> is the author's 64-hex public key.</li>
        </ul>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <KindCard
          title="One-shot Spirit"
          abi='abi "vudo"'
          points={[
            'Exports main() and runs once to a result',
            'Calls host_* functions from the "vudo" import module (log, time, random, storage, network, credits)',
            'Gets only the capabilities it was granted',
          ]}
        />
        <KindCard
          title="World Spirit"
          abi='abi "vudo_world_v1"'
          points={[
            'Exports init, tick, frame and state_hash_ptr',
            'Runs a deterministic 60 Hz fixed-step loop; rendering never changes the result',
            'Commits a state hash: SHA-256("vudo.world.state.v1" ‖ 0x00 ‖ state bytes)',
          ]}
        />
      </div>

      <InfoBox title="The determinism promise" variant="success">
        For a world Spirit, the same input gives the same <strong>state hash</strong> on your laptop, in any
        browser, and on any node of the mesh. That is how you check a node's run: compare its hash with yours.
      </InfoBox>

      <div>
        <h3 className="text-xl font-bold text-[var(--text-primary)]">The pipeline, end to end</h3>
        <div className="mt-4 grid md:grid-cols-5 gap-3 text-center">
          <Stage icon="📜" label="DOL source" sub="main.dol / world.dol" />
          <Stage icon="⚙️" label="vudo build" sub="DOL → WASM, no Rust step" />
          <Stage icon="✍️" label="vudo publish" sub="signs with your key" />
          <Stage icon="🍄" label="nexus.univrs.io" sub="checks, stores, announces" />
          <Stage icon="▶️" label="/play · vudo summon" sub="browser or node" />
        </div>
      </div>

      <div>
        <h3 className="text-xl font-bold text-[var(--text-primary)]">Lifecycle on a node</h3>
        <p className="text-[var(--text-secondary)] mt-2">
          A hosted instance moves through six states. Only ten transitions are legal, and the node rejects all others:
        </p>
        <pre className="mt-3 p-4 rounded-lg bg-[var(--bg-hover)] text-sm font-mono text-[var(--text-secondary)] overflow-x-auto">{`Seed     → Sprout | Decompose
Sprout   → Bloom  | Wilt
Bloom    → Dormant | Wilt
Dormant  → Sprout | Decompose
Wilt     → Sprout | Decompose`}</pre>
        <p className="text-sm text-[var(--text-muted)] mt-2">
          A Lean 4 proof checks this state machine, and a differential oracle compares it with the Rust code. The
          lifecycle state "Sprout" is a different thing from the Sprout world in Section 6.
        </p>
      </div>

      <NextButton onClick={onNext} label="Write one in DOL →" />
    </motion.div>
  );
}

// ============================================================================
// 2. Write it in DOL
// ============================================================================

const HELLO_DOL_STEP = `// worlds/spirits/hello-dol/hello.dol (excerpt): a world written only in DOL.
sex fun host_time_monotonic_us() -> i64
sex fun host_input_poll(buf_ptr: i32, buf_cap: i32, result_ptr: i32, result_len: i32) -> i32

// Committed world state
sex var TICK: i64 = 0
sex var POS: i64 = 0
// Input state (held keys), folded into the next ticks
sex var RIGHT: i64 = 0
sex var LEFT: i64 = 0

sex fun step() {
    if RIGHT == 1 {
        POS = POS + 1
    }
    if LEFT == 1 {
        POS = POS - 1
    }
    if POS > 60 {
        POS = 60
    }
    if POS < -60 {
        POS = -60
    }
    TICK = TICK + 1
    commit()
}

sex fun tick() -> i32 {
    step()
    return 0
}`;

function DOLSection({ onNext }: { onNext: () => void }) {
  return (
    <motion.div initial={false} animate={{ opacity: 1 }} className="space-y-8">
      <div>
        <h2 className="text-2xl font-bold text-[var(--text-primary)]">Write it in DOL</h2>
        <p className="text-[var(--text-secondary)] mt-3">
          DOL compiles <strong>directly to WebAssembly</strong>. The compiler (<code>dol</code> {DOL_VERSION}) emits WASM
          bytecode from the DOL syntax tree, with no Rust step in between. A <code>sex fun</code> declared without
          a body becomes a <strong>host import</strong>: the runtime supplies it, and only if the Spirit has the
          matching capability.
        </p>
      </div>

      <CodeBlock title="src/main.dol, exactly as `vudo new hello-spirit` creates it" code={helloSpiritDol} language="dol" />
      <p className="text-sm text-[var(--text-muted)] -mt-4">
        This file compiles with the same browser build of DOL {DOL_VERSION} that runs the <Link to="/editor" className="text-[var(--nx-accent)] hover:underline">Playground</Link>.
      </p>

      <div className="grid md:grid-cols-2 gap-4">
        <ImportList
          module='"vudo"'
          who="One-shot Spirits"
          names={['host_log', 'host_time_now', 'host_random_bytes', 'host_storage_read / write / delete', 'host_network_broadcast / recv', 'host_credit_balance / reserve / consume / release …']}
        />
        <ImportList
          module='"vudo_world_v1"'
          who="World Spirits"
          names={['host_time_monotonic_us', 'host_input_poll', 'host_gpu_create_mesh / material / texture', 'host_gpu_submit', 'host_physics_raycast …', 'host_capability_query']}
        />
      </div>

      <div>
        <h3 className="text-xl font-bold text-[var(--text-primary)]">Two ways to write a world</h3>
        <div className="grid md:grid-cols-2 gap-4 mt-4">
          <TrackCard
            title="DOL + Rust"
            body="world.dol holds the world's name, tick rate, exports, capabilities, budgets and every content value. The behaviour is Rust, built to wasm32. This is what vudo new --template world creates. The cube and sprout worlds work this way."
          />
          <TrackCard
            title="DOL only"
            body="Tick, input and even the SHA-256 state hash are written in DOL and compiled straight to WASM. hello-dol is the reference: no Rust at all, published and run on nexus like any other world."
          />
        </div>
      </div>

      <CodeBlock title="DOL only: hello-dol moves a triangle, one step per tick" code={HELLO_DOL_STEP} language="dol" />
      <CodeBlock title="DOL + Rust: sprout's world.dol declares the session" code={sproutWorldDol} language="dol" />

      <NextButton onClick={onNext} label="Build and test it →" />
    </motion.div>
  );
}

// ============================================================================
// 3. Build & Test
// ============================================================================

function BuildSection({ onNext }: { onNext: () => void }) {
  return (
    <motion.div initial={false} animate={{ opacity: 1 }} className="space-y-8">
      <div>
        <h2 className="text-2xl font-bold text-[var(--text-primary)]">Build and test with the vudo CLI</h2>
        <p className="text-[var(--text-secondary)] mt-3">
          Install <code>vudo</code> and create your author key once. The key lives in
          <code> ~/.config/vudo/keys/default.key</code>. Only you can read the file (mode 0600), and it never
          goes inside a project.
        </p>
      </div>

      <CodeBlock language="bash" title="Install and create your key" code={`cargo install --git https://github.com/univrs/vudo vudo_cli --locked
vudo keygen
#   Public key: 1b333f09…e354e878
# ✓ Use the public key as \`author\` in manifest.toml.`} />

      <CodeBlock language="bash" title="A one-shot Spirit" code={`vudo new hello-spirit          # manifest.toml, src/main.dol, tests/, README.md
cd hello-spirit
vudo build                     # DOL → WASM: hello-spirit.spirit
vudo run hello-spirit.spirit --capabilities log`} />

      <CodeBlock language="bash" title="A world Spirit" code={`vudo new hello-world --template world
cd hello-world
vudo build
# ✓ Built world Spirit: "./hello-world.wasm" (148764 bytes)
vudo test
#   golden scripted-session ... ok (tick 634, b4bffdcbd52d42c1)
#   golden idle-600-ticks ... ok (tick 601, a3c13a1817f94adc)
vudo run                       # Tick: 634, State hash: b4bffdcb…
vudo serve                     # play it locally in your browser`} />

      <InfoBox title="Goldens: tests that are just hashes" variant="success">
        A <strong>golden</strong> is a known-good state hash at a known tick, pinned in <code>vudo.toml</code>.
        <code> vudo test</code> replays each session headless on a fresh instance and fails if any hash differs.
        Change the world on purpose, then run <code>vudo test --bless</code> to pin the new hashes.
      </InfoBox>

      <div>
        <h3 className="text-xl font-bold text-[var(--text-primary)]">What the manifest carries</h3>
        <pre className="mt-3 p-4 rounded-lg bg-[var(--bg-hover)] text-sm font-mono text-[var(--text-secondary)] overflow-x-auto">{`name = "hello-world"
version = { major = 0, minor = 1, patch = 0 }
author = "<your 64-hex public key>"   # nodes require author == signer
abi = "vudo_world_v1"
capabilities = ["world_time", "world_input", "world_render"]

[resources]
fuel = 50_000_000                     # the most a node may spend on one run`}</pre>
      </div>

      <NextButton onClick={onNext} label="Sign and publish →" />
    </motion.div>
  );
}

// ============================================================================
// 4. Sign & Publish
// ============================================================================

function PublishSection({ onNext }: { onNext: () => void }) {
  return (
    <motion.div initial={false} animate={{ opacity: 1 }} className="space-y-8">
      <div>
        <h2 className="text-2xl font-bold text-[var(--text-primary)]">Sign and publish to the mesh</h2>
        <p className="text-[var(--text-secondary)] mt-3">
          <code>vudo publish</code> builds the Spirit, signs it with your key and uploads it to a node. The node
          checks both signatures, stores the package under its content hash and announces it to the other nodes.
        </p>
      </div>

      <div className="grid md:grid-cols-3 gap-4">
        <SigCard title="manifest.signature" body='Ed25519 over the manifest content hash, domain-tagged "vudo.manifest.content.v2", so a signature can never be replayed as some other kind of message.' />
        <SigCard title="wasm_signature" body="Ed25519 over SHA-256 of the WASM bytes. If one byte of the code changes, this signature fails." />
        <SigCard title="content hash" body="SHA-256 of the whole signed package. This is the address you share, and it always means these exact bytes." />
      </div>

      <CodeBlock language="toml" title="vudo.toml: point the project at a node" code={`[publish]
node = "https://nexus.univrs.io"
auth = { env = "NEXUS_AUTH" }   # the name of an env var; vudo refuses inline passwords`} />

      <CodeBlock language="bash" title="Check first, then publish" code={`vudo publish --dry-run                            # build + sign, send nothing
vudo sign --verify hello-world.signed.spirit

export NEXUS_AUTH=user:password
vudo publish
#   Content hash: f94002ad…2e40f9
#   DHT name: /dolos/spirit-name/<your public key>/hello-world@0.1.0
#   Play URL: https://vudo.univrs.io/play/<your public key>/hello-world@0.1.0
# ✓ <your public key>/hello-world@0.1.0 published on https://nexus.univrs.io`} />

      <InfoBox title="Reading is free, writing needs an account" variant="info">
        Anyone can fetch a published package without an account: <code>vudo fetch &lt;author&gt;/hello-world@0.1.0</code>.
        vudo verifies both signatures before it writes anything to disk. Publishing and running Spirits on a node
        need a nexus.univrs.io write account. To publish a change, bump <code>version</code> in the manifest.
      </InfoBox>

      <NextButton onClick={onNext} label="See how nexus hosts it →" />
    </motion.div>
  );
}

// ============================================================================
// 5. Hosting on Nexus
// ============================================================================

function NexusSection({ onNext }: { onNext: () => void }) {
  return (
    <motion.div initial={false} animate={{ opacity: 1 }} className="space-y-8">
      <div>
        <h2 className="text-2xl font-bold text-[var(--text-primary)]">Hosting on Nexus</h2>
        <p className="text-[var(--text-secondary)] mt-3">
          nexus.univrs.io is a mesh of four <code>mycelial-node</code> hosts on GCP, Hetzner, AWS and Azure. They
          talk over libp2p and are built with Spirit hosting turned on.
        </p>
      </div>

      <div className="space-y-3">
        <FlowStep n={1} title="Check on upload" body="POST /api/packages. The node verifies the manifest signature, the WASM magic number and the wasm_signature. If either signature fails, nothing is stored or announced." />
        <FlowStep n={2} title="Store and announce" body="The package is stored under its SHA-256. The node gossips it on /mycelial/1.0.0/spirits, writes the name record /dolos/spirit-name/{author}/{name}@{version} to the DHT, and registers as a provider." />
        <FlowStep n={3} title="Fetch from a peer" body="Another node pulls the bytes over /mycelial/spirit-fetch/1.0.0. It drops anything whose hash does not match, re-checks both signatures, checks that the signed manifest really carries the requested name, and then becomes a provider too." />
        <FlowStep n={4} title="Run" body="POST /api/spirits runs a package by name or hash. A world gets a session of ticks or an input script, and the node answers with its tick, state hash, fuel used and credits charged." />
      </div>

      <div className="grid md:grid-cols-3 gap-4">
        <SigCard title="Fuel" body="The budget is min(what you request, the signed resources.fuel). With no signed budget the default is 1,000,000, and no run ever gets more than 50,000,000." />
        <SigCard title="Credits" body="Before a run, the node reserves the worst case: base_cost + per_fuel_cost × fuel. Afterwards it consumes what was actually burnt and releases the rest. A failed run still pays for the fuel it burnt." />
        <SigCard title="Memory" body="The manifest sets the memory limit, and the VM refuses to grow memory past it." />
      </div>

      <InfoBox title="Proven, not just tested" variant="success">
        The rules above are proved in Lean 4 (univrs/univrs-proofs), with no <code>sorry</code> left:
        <code> memory_never_exceeds_limit</code>, credit conservation across reserve → consume → release, and the
        lifecycle state machine. Python differential oracles replay the same traces against the Rust code, so the
        proofs and the implementation cannot drift apart unnoticed.
      </InfoBox>

      <CodeBlock language="bash" title="Run your world on a node and check it against your machine" code={`vudo summon <your public key>/hello-world@0.1.0 --golden scripted-session
#   Tick: 634
#   State hash: b4bffdcbd52d42c174c256d2b644a8ed297a8936099a0171998914e9cb66383d
# ✓ world ran on the node

vudo summon <name> --script tests/session.script.json --local-check
#   Local check: node and local run agree`} />
      <p className="text-sm text-[var(--text-muted)] -mt-4">
        Checked live on 2026-12-06: cube@0.1.1 reached the same tick, state hash and fuel (25,201,638) on the node
        as on its author's machine.
      </p>

      <div>
        <h3 className="text-xl font-bold text-[var(--text-primary)]">Play it in your browser</h3>
        <p className="text-[var(--text-secondary)] mt-2">
          <code>/play</code> fetches a package from nexus and checks it <strong>in your browser</strong> before it
          runs anything: the content hash, the package format, the signed name, the manifest signature, the WASM
          signature and the world ABI. If all six pass, it shows VERIFIED and plays the world. The world gets only
          the capabilities its signed manifest declares.
        </p>
        <div className="mt-4 rounded-xl border border-[var(--border-color)] overflow-hidden">
          {LIVE_PACKAGES.map((p) => (
            <Link
              key={p.hash}
              to={`/play/${p.hash}`}
              className="flex flex-col md:flex-row md:items-center gap-1 md:gap-4 px-4 py-3 border-b border-[var(--border-color)] last:border-0 hover:bg-[var(--border-color)] transition"
            >
              <span className="font-mono text-[var(--nx-accent)] md:w-40">{p.name}@{p.version}</span>
              <span className="text-sm text-[var(--text-secondary)] flex-1">{p.note}</span>
              <span className="font-mono text-xs text-[var(--text-muted)]">{p.hash.slice(0, 12)}…</span>
            </Link>
          ))}
        </div>
      </div>

      <NextButton onClick={onNext} label="Meet the Sprouts →" />
    </motion.div>
  );
}

// ============================================================================
// 6. Sprouts
// ============================================================================

function SproutsSection({ onNext }: { onNext: () => void }) {
  return (
    <motion.div initial={false} animate={{ opacity: 1 }} className="space-y-8">
      <div>
        <h2 className="text-2xl font-bold text-[var(--text-primary)]">Sprouts: a world grown from a seed</h2>
        <p className="text-[var(--text-secondary)] mt-3">
          A <strong>Sprout</strong> is a world Spirit born from a secret 32-byte seed. The seed grows a unique gold
          mycelial network that settles in six seconds: 360 ticks at 60 Hz. Sprout uses only integer and fixed-point
          maths, so every host that runs the same seed reaches the same state hash. That includes the browser, the
          <code> vudo</code> CLI and a nexus node.
        </p>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <SigCard title="The seed is input" body="The seed is not a parameter. It arrives as four key events at tick 1, where it is committed and the spore germinates. Later seed events are ignored, and the state hash covers the seed." />
        <SigCard title="Built reproducibly" body="sprout.wasm is built with a pinned Rust toolchain, remapped paths and SOURCE_DATE_EPOCH=0. CI rebuilds it and fails if the bytes drift from the committed binary. It is published on nexus as sprout@0.1.0." />
      </div>

      <div className="space-y-3">
        <FlowStep n={1} title="Summon, anonymously" body="On imagine.univrs.io you can grow a Sprout without signing in. The server draws a random seed, so nothing about the birth is derived from your email." />
        <FlowStep n={2} title="Or sign in for a lasting Sprout" body="Sign in with a 6-digit code sent to your email. Only after the code checks out does the server derive your lasting seed from that verified email, so the same email always grows the same Sprout. Your Sprouts are listed on /me, each one private, unlisted or public." />
        <FlowStep n={3} title="Watch it grow" body="Your browser runs sprout.wasm on the seed and draws the network as it grows." />
        <FlowStep n={4} title="Witness" body="A nexus node runs the same published package (sprout@0.1.0, pinned by its content hash) on the same seed. The page says the two runs are identical only when the state hashes match. Witnessing proves the Sprout grew honestly; it never makes anyone the owner." />
        <FlowStep n={5} title="Share" body={'Share links use the public sprout_id, which is SHA-256("univrs.sprout.id.v1" ‖ 0x00 ‖ seed), at /sprout/<sprout_id>. The seed itself stays out of the URL.'} />
      </div>

      <InfoBox title="A Spirit is never an identity" variant="info">
        Identity is specified in RFC 0005. Your account, your email and your Sprout are three different things: a
        Sprout belongs <em>to</em> an account but is never the account, and watching or witnessing one gives no
        ownership. A lasting seed is only ever derived after you prove you control the email. That closes the hole
        where anyone could grow, or unmask, the Sprout behind someone else's address. Your email never appears in a
        Sprout page, a network record or a log.
      </InfoBox>

      <a
        href="https://imagine.univrs.io"
        target="_blank"
        rel="noreferrer"
        className="inline-block px-6 py-3 border border-[rgb(var(--nx-champagne-rgb)/0.5)] text-[var(--nx-accent)] font-medium rounded-lg hover:bg-[var(--border-color)] transition"
      >
        Grow a Sprout on imagine.univrs.io ↗
      </a>

      <NextButton onClick={onNext} label="What's not done yet →" />
    </motion.div>
  );
}

// ============================================================================
// 7. Not Yet
// ============================================================================

const GAPS: { area: string; items: string[] }[] = [
  {
    area: 'Writing Spirits',
    items: [
      'vudo new and vudo build do not handle DOL-only worlds yet. Build them with the dol compiler, as hello-dol\'s build.sh does.',
      'DOL still lacks arrays, u16/u32, as casts and multi-file imports, so richer worlds like cube keep their behaviour in Rust.',
      'vudo check, and vudo test for one-shot DOL projects, are placeholders. Only world golden tests are real. fmt, doc and upgrade are stubs.',
    ],
  },
  {
    area: 'Publishing',
    items: [
      'Publishing needs a nexus.univrs.io write account. There is no self-serve sign-up yet.',
      'The Spirit list on /play does not yet show packages published directly to nexus. Open them by link instead.',
      'There is no marketplace listing or search yet.',
    ],
  },
  {
    area: 'The mesh',
    items: [
      'DHT name records are not signed yet. A forged record can block a name from resolving but cannot swap in another package, because the signed manifest is checked. Signed records are planned (RFC 0005).',
      'Nothing yet stops an author from binding one name@version to two different builds.',
      'Packages do not replicate on their own. A node holds one only after it fetches or runs it.',
      'The credit ledger lives in memory. Only base cost and fuel are charged, and hosting earns the node nothing yet.',
      'host_network_connect and host_network_listen are not hosted. Broadcast and receive are.',
    ],
  },
  {
    area: 'Sprouts and identity',
    items: [
      'Email codes are the only way to sign in. Whoever controls your mailbox can sign in as you, until passkeys arrive (RFC 0005 Phase 2).',
      'An anonymously born Sprout cannot be claimed yet. The claim mechanism is still an open question in RFC 0005.',
      'Nodes still gate writes with a shared login. Signed identity assertions, per-service pseudonyms and namespaces for author keys are later phases.',
    ],
  },
];

function GapsSection() {
  return (
    <motion.div initial={false} animate={{ opacity: 1 }} className="space-y-8">
      <div>
        <h2 className="text-2xl font-bold text-[var(--text-primary)]">Not yet: the honest gaps</h2>
        <p className="text-[var(--text-secondary)] mt-3">
          Everything in Sections 1–6 runs today. These are the parts that do not run yet, so you know where the edges are.
        </p>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        {GAPS.map((g) => (
          <div key={g.area} className="p-5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)]">
            <h3 className="text-lg font-bold text-[var(--text-primary)] mb-3">{g.area}</h3>
            <ul className="space-y-2">
              {g.items.map((item) => (
                <li key={item} className="text-sm text-[var(--text-secondary)] flex gap-2">
                  <span className="text-yellow-400">○</span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <InfoBox title="Go further" variant="success">
        The step-by-step CLI tutorials, every command run verbatim, are in{' '}
        <a href="https://github.com/univrs/vudo/tree/main/docs/tutorials" target="_blank" rel="noreferrer" className="text-[var(--nx-accent)] hover:underline">univrs/vudo docs/tutorials</a>.
        The design is in the DOL RFCs:{' '}
        <a href="https://github.com/univrs/dol/blob/main/worlds/RFC/0004-spirit-developer-path.md" target="_blank" rel="noreferrer" className="text-[var(--nx-accent)] hover:underline">RFC 0004</a>{' '}
        (the Spirit developer path) and{' '}
        <a href="https://github.com/univrs/dol/blob/main/worlds/RFC/0005-principal-identity.md" target="_blank" rel="noreferrer" className="text-[var(--nx-accent)] hover:underline">RFC 0005</a>{' '}
        (identity). For worlds you can open right now, see <Link to="/demos" className="text-[var(--nx-accent)] hover:underline">Demos</Link>.
      </InfoBox>
    </motion.div>
  );
}

// ============================================================================
// Small components
// ============================================================================

function KindCard({ title, abi, points }: { title: string; abi: string; points: string[] }) {
  return (
    <div className="p-5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)]">
      <div className="flex items-baseline justify-between mb-3">
        <h3 className="text-lg font-bold text-[var(--text-primary)]">{title}</h3>
        <code className="text-xs text-[var(--nx-accent)]">{abi}</code>
      </div>
      <ul className="space-y-2">
        {points.map((p) => (
          <li key={p} className="text-sm text-[var(--text-secondary)] flex gap-2">
            <span className="text-[var(--nx-accent)]">•</span>
            <span>{p}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Stage({ icon, label, sub }: { icon: string; label: string; sub: string }) {
  return (
    <div className="p-4 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)]">
      <div className="text-2xl mb-1">{icon}</div>
      <div className="text-sm font-medium text-[var(--text-primary)]">{label}</div>
      <div className="text-xs text-[var(--text-muted)]">{sub}</div>
    </div>
  );
}

function ImportList({ module, who, names }: { module: string; who: string; names: string[] }) {
  return (
    <div className="p-5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)]">
      <div className="text-xs text-[var(--text-muted)] mb-1">{who}</div>
      <h3 className="font-mono text-[var(--nx-accent)] mb-3">import module {module}</h3>
      <ul className="space-y-1">
        {names.map((n) => (
          <li key={n} className="font-mono text-xs text-[var(--text-secondary)]">{n}</li>
        ))}
      </ul>
    </div>
  );
}

function TrackCard({ title, body }: { title: string; body: string }) {
  return (
    <div className="p-5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)]">
      <h4 className="font-bold text-[var(--nx-accent)] mb-2">{title}</h4>
      <p className="text-sm text-[var(--text-secondary)]">{body}</p>
    </div>
  );
}

function SigCard({ title, body }: { title: string; body: string }) {
  return (
    <div className="p-5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)]">
      <h4 className="font-mono text-sm text-[var(--nx-accent)] mb-2">{title}</h4>
      <p className="text-sm text-[var(--text-secondary)]">{body}</p>
    </div>
  );
}

function FlowStep({ n, title, body }: { n: number; title: string; body: string }) {
  return (
    <div className="flex gap-4 p-4 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)]">
      <span className="w-8 h-8 shrink-0 rounded-full bg-[var(--bg-hover)] text-[var(--nx-accent)] font-bold flex items-center justify-center">{n}</span>
      <div>
        <h4 className="font-bold text-[var(--text-primary)]">{title}</h4>
        <p className="text-sm text-[var(--text-secondary)] mt-1">{body}</p>
      </div>
    </div>
  );
}

function NextButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button onClick={onClick} className="px-6 py-3 bg-[var(--nx-ink)] text-[var(--nx-ground)] font-medium rounded-lg hover:bg-[var(--border-color)] transition">
      {label}
    </button>
  );
}

function InfoBox({ title, variant, children }: { title: string; variant: 'info' | 'success' | 'warning'; children: React.ReactNode }) {
  const colors = {
    info: 'border-blue-500/30 bg-blue-500/5 text-blue-400',
    success: 'border-[rgb(var(--nx-champagne-rgb)/0.3)] bg-[var(--bg-hover)] text-[var(--nx-accent)]',
    warning: 'border-yellow-500/30 bg-yellow-500/5 text-yellow-400',
  };
  return (
    <div className={`p-4 rounded-lg border ${colors[variant]}`}>
      <h4 className="font-semibold mb-2">{title}</h4>
      <div className="text-sm text-[var(--text-secondary)]">{children}</div>
    </div>
  );
}

function CodeBlock({ title, code, language }: { title: string; code: string; language: string }) {
  return (
    <div className="rounded-xl border border-[var(--border-color)] overflow-hidden">
      <div className="px-4 py-2 bg-[var(--bg-surface)] border-b border-[var(--border-color)] flex items-center justify-between">
        <span className="text-sm text-[var(--text-muted)]">{title}</span>
        <span className="text-xs text-[var(--text-muted)] font-mono">{language}</span>
      </div>
      <pre className="p-4 bg-[var(--bg-hover)] overflow-x-auto">
        <code className="text-sm font-mono text-[var(--text-secondary)]">{code}</code>
      </pre>
    </div>
  );
}
