#!/usr/bin/env bash
# Pin the browser compiler to dol <version>, rebuild public/wasm and run the
# DOL checks. Used by .github/workflows/dol-sync.yml; runs locally too:
#   .github/scripts/dol-sync-bump.sh 0.8.6
set -euo pipefail
v=$1
cd "$(dirname "$0")/../.."
toml=packages/dol-wasm/Cargo.toml
# The binding crate's own version follows dol (build-info records both).
sed -i -E "0,/^version = \"[0-9.]+\"/s//version = \"$v\"/" "$toml"
sed -i -E "s/^dol = \{ version = \"=[0-9.]+\"/dol = { version = \"=$v\"/" "$toml"
grep -q "^dol = { version = \"=$v\"" "$toml" || { echo "could not pin dol in $toml" >&2; exit 1; }
(cd packages/dol-wasm && cargo update -p dol --precise "$v")
packages/dol-wasm/build.sh
npm run -s test:dol-wasm
npm run -s test:dol-examples
