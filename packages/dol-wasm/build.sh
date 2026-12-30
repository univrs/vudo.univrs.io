#!/bin/bash
# DOL-WASM Build Script
# Compiles the Rust WASM module using wasm-pack

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
OUT_DIR="$PROJECT_ROOT/public/wasm"

echo "================================"
echo "DOL-WASM Build Script"
echo "================================"
echo ""
echo "Script directory: $SCRIPT_DIR"
echo "Project root: $PROJECT_ROOT"
echo "Output directory: $OUT_DIR"
echo ""

# Check if wasm-pack is installed
if ! command -v wasm-pack &> /dev/null; then
    echo "Error: wasm-pack is not installed."
    echo "Install it with: cargo install wasm-pack"
    echo "Or visit: https://rustwasm.github.io/wasm-pack/installer/"
    exit 1
fi

# Check if Rust is installed
if ! command -v rustc &> /dev/null; then
    echo "Error: Rust is not installed."
    echo "Install it from: https://rustup.rs/"
    exit 1
fi

# Create output directory if it doesn't exist
mkdir -p "$OUT_DIR"

echo "Building dol-wasm..."
echo ""

# Build into a scratch dir (wasm-pack also writes package.json/.gitignore/README)
# and copy only the browser artifacts the site serves.
cd "$SCRIPT_DIR"
# Note: wasm-bindgen 0.2.106 is not byte-deterministic (rebuilds of the same
# inputs can differ in the .wasm), so build-info.json records the hashes of the
# committed build rather than promising bit-for-bit rebuilds.
TMP_OUT="$SCRIPT_DIR/target/wasm-pack-web"
rm -rf "$TMP_OUT"
wasm-pack build --release --target web --out-dir "$TMP_OUT" -- --locked
for f in dol_wasm.js dol_wasm_bg.wasm dol_wasm.d.ts; do
    cp "$TMP_OUT/$f" "$OUT_DIR/$f"
done

# The worlds/lib sources at the pinned dol rev, for compile_world's `use`
# resolution (ADR-015): the dol git checkout cargo resolved, keyed by path
# under worlds/lib (ui/text.dol), the way resolve_source looks them up.
DOL_DIR="$(cargo metadata --format-version 1 --locked | node -e '
const m = JSON.parse(require("fs").readFileSync(0, "utf8"));
const p = m.packages.find((p) => p.name === "dol" && String(p.source).startsWith("git+"));
if (!p) process.exit(1);
console.log(require("path").dirname(p.manifest_path));')"
[ -d "$DOL_DIR/worlds/lib" ] || { echo "no worlds/lib in the dol checkout ($DOL_DIR)" >&2; exit 1; }
DOL_DIR="$DOL_DIR" OUT_DIR="$OUT_DIR" node --input-type=module -e '
import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
const lib = join(process.env.DOL_DIR, "worlds/lib");
const files = {};
const walk = (d) => { for (const n of readdirSync(d).sort()) { const p = join(d, n);
  if (statSync(p).isDirectory()) walk(p); else if (n.endsWith(".dol")) files[relative(lib, p)] = readFileSync(p, "utf8"); } };
walk(lib);
writeFileSync(`${process.env.OUT_DIR}/dol-lib.json`, JSON.stringify({ source: "worlds/lib", files }, null, 2) + "\n");'

# Record what was built and with which toolchain. scripts/check-dol-wasm.mjs
# (npm run test:dol-wasm) verifies the committed files against this.
DOL_VERSION="$(awk '/^name = "dol"$/{f=1;next} f&&/^version = /{gsub(/"/,"",$3);print $3;exit}' Cargo.lock)"
WASM_BINDGEN_VERSION="$(awk '/^name = "wasm-bindgen"$/{f=1;next} f&&/^version = /{gsub(/"/,"",$3);print $3;exit}' Cargo.lock)"
CRATE_VERSION="$(awk -F'"' '/^version = /{print $2;exit}' Cargo.toml)"
# source = "git+https://github.com/univrs/dol?rev=<rev>#<rev>"
DOL_REV="$(awk '/^name = "dol"$/{f=1;next} f&&/^source = /{sub(/.*#/,"");gsub(/"/,"");print;exit}' Cargo.lock)"
[ -n "$DOL_REV" ] || { echo "Cargo.lock has no git source for dol" >&2; exit 1; }
DOL_REV="$DOL_REV" DOL_VERSION="$DOL_VERSION" CRATE_VERSION="$CRATE_VERSION" WASM_BINDGEN_VERSION="$WASM_BINDGEN_VERSION" \
RUSTC_VERSION="$(rustc --version)" WASM_PACK_VERSION="$(wasm-pack --version)" OUT_DIR="$OUT_DIR" \
node --input-type=module -e '
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
const e = process.env;
const sha = (f) => createHash("sha256").update(readFileSync(`${e.OUT_DIR}/${f}`)).digest("hex");
const info = {
  dol_version: e.DOL_VERSION,
  dol_source: "github.com/univrs/dol",
  dol_rev: e.DOL_REV,
  dol_wasm_version: e.CRATE_VERSION,
  rustc: e.RUSTC_VERSION,
  wasm_pack: e.WASM_PACK_VERSION,
  wasm_bindgen: e.WASM_BINDGEN_VERSION,
  build: "packages/dol-wasm/build.sh (wasm-pack build --release --target web -- --locked)",
  sha256: Object.fromEntries(["dol_wasm_bg.wasm", "dol_wasm.js", "dol_wasm.d.ts", "dol-lib.json"].map((f) => [f, sha(f)])),
};
writeFileSync(`${e.OUT_DIR}/build-info.json`, JSON.stringify(info, null, 2) + "\n");
'
echo ""
echo "================================"
echo "Build complete!"
echo "================================"
echo ""
echo "Output files:"
ls -la "$OUT_DIR"/dol_wasm* "$OUT_DIR/dol-lib.json" "$OUT_DIR/build-info.json"
cat "$OUT_DIR/build-info.json"
echo ""
echo "You can now import the WASM module in your JavaScript/TypeScript code:"
echo ""
echo "  import init, { compile_dol, validate_dol, dol_version } from '/wasm/dol_wasm.js';"
echo ""
echo "  async function main() {"
echo "    await init();"
echo "    console.log('DOL', dol_version()); // the dol version at the pinned rev"
echo "    const result = compile_dol('gen Counter { has value: i32  fun get() -> i32 { return self.value } }');"
echo "    console.log(result);"
echo "  }"
echo ""
