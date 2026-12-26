#!/usr/bin/env bash
# Pin the browser compiler to a univrs/dol git revision, rebuild public/wasm
# and run the DOL checks. Bumps are made by hand in a PR (decision
# 2026-12-25: dol releases only at Elixir narrative milestones, so the site
# follows a rev of dol main, not crates.io):
#   .github/scripts/dol-bump-rev.sh <40-hex rev on univrs/dol main>
set -euo pipefail
rev=$1
[[ $rev =~ ^[0-9a-f]{40}$ ]] || { echo "give the full 40-hex rev, got '$rev'" >&2; exit 1; }
cd "$(dirname "$0")/../.."
toml=packages/dol-wasm/Cargo.toml
sed -i -E "s#^(dol = \{ git = \"https://github.com/univrs/dol\", rev = \")[0-9a-f]{40}\"#\1$rev\"#" "$toml"
grep -q "rev = \"$rev\"" "$toml" || { echo "could not pin dol in $toml" >&2; exit 1; }
(cd packages/dol-wasm && cargo update -p dol)
packages/dol-wasm/build.sh
npm run -s test:dol-wasm
npm run -s test:dol-examples
